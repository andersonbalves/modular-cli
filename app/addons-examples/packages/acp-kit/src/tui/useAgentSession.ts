import type { RequestPermissionRequest, RequestPermissionResponse } from "@agentclientprotocol/sdk";
import { sdkErrors, type CliError, type ProcessPort } from "@modular-cli/sdk";
import type { SelectItem } from "@modular-cli/tui-components";
import { err, ok, type Result } from "neverthrow";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  describeExit,
  startAgent,
  type AgentConnection,
  type AuthMethod,
  type OpenHow,
  type OpenResult,
} from "../application/session/agent-session.flow.js";
import type { AgentExtension } from "../application/session/extension.js";
import { promptBlocks, type EncodedPrompt } from "../domain/mentions/mentions.js";
import {
  autoCancelsPermissions,
  cancelAll,
  emptyQueue,
  enqueue,
  answered,
  nextPhase,
  visible,
  type SessionEvent,
  type SessionPhase,
} from "../domain/session/session.state.js";
import { turnTelemetry, type TurnTelemetry } from "../domain/telemetry/telemetry.js";
import {
  initialTranscript,
  reduceTranscript,
  type TranscriptEvent,
  type TranscriptState,
} from "../domain/transcript/transcript.js";
import { modelOption } from "./StatusBar.js";

export interface UseAgentSessionOptions {
  readonly process: ProcessPort;
  readonly agentName: string;
  readonly start: {
    readonly executable: string;
    readonly args: readonly string[];
    readonly path?: string;
  };
  readonly cwd: string;
  readonly client: { readonly name: string; readonly version: string };
  /**
   * How the session opens.
   *
   * @defaultValue `{ kind: "new" }`
   */
  readonly open?: OpenChoice;
  /** Sent as the first turn once the session is open. */
  readonly initialPrompt?: string;
  readonly extension?: AgentExtension;
  readonly startTimeoutMs?: number;
  /**
   * Minimum time between redraws caused by the agent's stream, in ms.
   *
   * @defaultValue `33`
   */
  readonly flushMs?: number;
  /** Aborted by `ctrl+c`: the agent is closed and `onDone` gets `CANCELLED`. */
  readonly signal: AbortSignal;
  /** Called once when the view is finished: `ok` after `/exit`, `err` for `ctrl+c`. */
  readonly onDone: (result: Result<void, CliError>) => void;
  /** Called when a turn ends, with counts only (REQ-AGENT-13). */
  readonly onTurn?: (telemetry: TurnTelemetry) => void;
}

/** How the session opens, or `pick`: list the saved sessions and let the person choose (`--resume` without a value). */
export type OpenChoice = OpenHow | { readonly kind: "pick" };

export interface PickerState {
  readonly title: string;
  readonly items: readonly SelectItem<string>[];
  readonly apply: (value: string) => void;
  /** What `esc` does; without it the picker just closes. */
  readonly cancel?: () => void;
}

export type Screen =
  | { readonly kind: "starting" }
  | { readonly kind: "auth"; readonly methods: readonly AuthMethod[]; readonly error?: string }
  | { readonly kind: "chat" }
  | { readonly kind: "failed"; readonly error: CliError; readonly stderr: readonly string[] }
  | ({ readonly kind: "picker" } & PickerState);

export interface AgentSession {
  readonly screen: Screen;
  readonly transcript: TranscriptState;
  readonly phase: SessionPhase;
  /** The permission request on screen, if any. */
  readonly permission: RequestPermissionRequest | undefined;
  /** When the running turn started (ms since epoch). */
  readonly turnStartedAt: number | undefined;
  /**
   * Returns `false` when the text was refused and must stay in the field. `encoded` is what goes to
   * the agent when it differs from the text shown (rewritten mentions, resource links).
   */
  readonly submit: (text: string, encoded?: EncodedPrompt) => void | false;
  /** `esc`: interrupts the turn, or closes a picker. */
  readonly back: () => void;
  readonly answerPermission: (optionId: string) => void;
  readonly authenticate: (methodId: string) => void;
  readonly restart: () => void;
  readonly exit: () => void;
  readonly cycleMode: () => void;
  readonly commands: readonly string[];
}

const STOP_NOTICES: Readonly<Record<string, { level: "info" | "warn"; text: string }>> = {
  cancelled: { level: "info", text: "Turno interrompido." },
  refusal: { level: "warn", text: "O agente recusou o pedido." },
  max_tokens: { level: "warn", text: "O agente atingiu o limite de tokens do turno." },
  max_turn_requests: { level: "warn", text: "O agente atingiu o limite de requisições do turno." },
};

const CANCELLED: RequestPermissionResponse = { outcome: { outcome: "cancelled" } };

interface Pending {
  readonly request: RequestPermissionRequest;
  readonly resolve: (response: RequestPermissionResponse) => void;
}

/** The state machine of one chat session: process, transcript, turns and permissions (REQ-AGENT-01..09). */
export const useAgentSession = (options: UseAgentSessionOptions): AgentSession => {
  const [screen, setScreen] = useState<Screen>({ kind: "starting" });
  const [transcript, setTranscript] = useState<TranscriptState>(initialTranscript);
  const [phase, setPhaseState] = useState<SessionPhase>("starting");
  const [permission, setPermission] = useState<RequestPermissionRequest | undefined>();
  const [turnStartedAt, setTurnStartedAt] = useState<number | undefined>();

  const opts = useRef(options);
  opts.current = options;
  const core = useRef({
    connection: undefined as AgentConnection | undefined,
    phase: "starting" as SessionPhase,
    queue: emptyQueue<Pending>(),
    transcript: initialTranscript,
    pending: [] as TranscriptEvent[],
    timer: undefined as ReturnType<typeof setTimeout> | undefined,
    done: false,
    generation: 0,
    initialSent: false,
  }).current;
  const submitRef = useRef<(text: string) => void | false>(() => false);

  const flush = useCallback(() => {
    if (core.timer !== undefined) clearTimeout(core.timer);
    core.timer = undefined;
    if (core.pending.length === 0) return;
    core.transcript = core.pending.reduce(reduceTranscript, core.transcript);
    core.pending = [];
    setTranscript(core.transcript);
  }, [core]);

  const push = useCallback(
    (event: TranscriptEvent) => {
      core.pending.push(event);
      core.timer ??= setTimeout(flush, opts.current.flushMs ?? 33);
    },
    [core, flush],
  );

  const notice = useCallback(
    (level: "info" | "warn" | "error", text: string) => push({ type: "notice", level, text }),
    [push],
  );

  const showPermission = useCallback(() => setPermission(visible(core.queue)?.request), [core]);

  const cancelPermissions = useCallback(() => {
    const { queue, cancelled } = cancelAll(core.queue);
    core.queue = queue;
    for (const item of cancelled) item.resolve(CANCELLED);
    showPermission();
  }, [core, showPermission]);

  /** Moves the phase machine and runs its effects other than sending a prompt. */
  const move = useCallback(
    (event: SessionEvent) => {
      const step = nextPhase(core.phase, event);
      core.phase = step.phase;
      setPhaseState(step.phase);
      for (const effect of step.effects) {
        if (effect === "sendCancel" && core.transcript.sessionId !== undefined) {
          core.connection?.cancel(core.transcript.sessionId);
        }
        if (effect === "cancelPermissions") cancelPermissions();
      }
      return step;
    },
    [core, cancelPermissions],
  );

  const finish = useCallback(
    async (result: Result<void, CliError>) => {
      if (core.done) return;
      core.done = true;
      cancelPermissions();
      await core.connection?.close(core.transcript.sessionId);
      opts.current.onDone(result);
    },
    [core, cancelPermissions],
  );

  const afterOpen = useCallback(
    (connection: AgentConnection, result: OpenResult) => {
      if (result.kind === "needsAuth") {
        move({ type: "initialized", authRequired: true });
        setScreen({ kind: "auth", methods: result.methods });
        return;
      }
      if (core.phase === "starting") move({ type: "initialized", authRequired: false });
      else move({ type: "authenticated" });
      void connection;
      setScreen({ kind: "chat" });
      const initial = opts.current.initialPrompt;
      if (initial !== undefined && initial.trim() !== "" && !core.initialSent) {
        core.initialSent = true;
        submitRef.current(initial);
      }
    },
    [core, move],
  );

  const open = useCallback(
    async (connection: AgentConnection, choice: OpenChoice) => {
      const openWith = async (how: OpenHow) => {
        const result = await connection.openSession(how);
        if (result.isErr()) {
          const error = result.error;
          setScreen({ kind: "failed", error, stderr: connection.stderrTail() });
          return;
        }
        afterOpen(connection, result.value);
      };
      if (choice.kind !== "pick") return openWith(choice);
      const listed = await connection.listSessions();
      const sessions = listed.isOk() ? listed.value : [];
      if (sessions.length === 0) return openWith({ kind: "new" });
      setScreen({
        kind: "picker",
        title: "Retomar sessão",
        items: sessions.map((session) => ({
          label: session.title ?? session.sessionId,
          value: session.sessionId,
          ...(session.updatedAt === undefined ? {} : { hint: session.updatedAt }),
        })),
        apply: (sessionId) => {
          setScreen({ kind: "starting" });
          void openWith({ kind: "load", sessionId });
        },
        cancel: () => {
          setScreen({ kind: "starting" });
          void openWith({ kind: "new" });
        },
      });
      return undefined;
    },
    [afterOpen],
  );

  const begin = useCallback(
    async (resume: string | undefined) => {
      const generation = ++core.generation;
      core.phase = "starting";
      setPhaseState("starting");
      setScreen({ kind: "starting" });
      const o = opts.current;
      const started = await startAgent(
        { process: o.process },
        {
          agentName: o.agentName,
          executable: o.start.executable,
          args: o.start.args,
          ...(o.start.path === undefined ? {} : { path: o.start.path }),
          cwd: o.cwd,
          client: o.client,
          ...(o.startTimeoutMs === undefined ? {} : { startTimeoutMs: o.startTimeoutMs }),
        },
        {
          onOpened: (session) => push({ type: "opened", ...session }),
          onDetails: (session) => push({ type: "details", ...session }),
          onUpdate: (sessionId, update) => push({ type: "update", sessionId, update }),
          onPermission: (request) =>
            new Promise<RequestPermissionResponse>((resolve) => {
              if (autoCancelsPermissions(core.phase)) {
                resolve(CANCELLED);
                return;
              }
              core.queue = enqueue(core.queue, { request, resolve });
              showPermission();
            }),
          onExit: (exit, stderr) => {
            if (core.done || generation !== core.generation) return;
            flush();
            cancelPermissions();
            move({ type: "exited" });
            setTurnStartedAt(undefined);
            setScreen({
              kind: "failed",
              error: sdkErrors.agentExited(o.agentName, describeExit(exit)),
              stderr,
            });
          },
          ...(o.extension?.onExtNotification === undefined
            ? {}
            : { onExtNotification: o.extension.onExtNotification.bind(o.extension) }),
          ...(o.extension?.onExtRequest === undefined
            ? {}
            : { onExtRequest: o.extension.onExtRequest.bind(o.extension) }),
        },
      );
      if (generation !== core.generation) {
        if (started.isOk()) await started.value.close();
        return;
      }
      if (started.isErr()) {
        setScreen({ kind: "failed", error: started.error, stderr: [] });
        return;
      }
      core.connection = started.value;
      const how: OpenChoice =
        resume !== undefined && started.value.info.loadSession
          ? { kind: "load", sessionId: resume }
          : (o.open ?? { kind: "new" });
      await open(started.value, how);
    },
    [core, push, flush, move, open, showPermission, cancelPermissions],
  );

  useEffect(() => {
    void begin(undefined);
    return () => {
      core.generation += 1;
      if (core.timer !== undefined) clearTimeout(core.timer);
      void core.connection?.close(core.transcript.sessionId);
    };
  }, [begin, core]);

  useEffect(() => {
    const { signal } = options;
    const onAbort = () => void finish(err(sdkErrors.operationCancelled()));
    if (signal.aborted) onAbort();
    signal.addEventListener("abort", onAbort, { once: true });
    return () => signal.removeEventListener("abort", onAbort);
  }, [options, finish]);

  const runTurn = useCallback(
    async (text: string, encoded?: EncodedPrompt) => {
      // The opened session may still be waiting for the throttled flush.
      flush();
      const connection = core.connection;
      const sessionId = core.transcript.sessionId;
      if (connection === undefined || sessionId === undefined) return;
      push({
        type: "user",
        text,
        ...(encoded === undefined || encoded.text === text ? {} : { sent: encoded.text }),
      });
      flush();
      const before = core.transcript.entries.length;
      const startedAt = Date.now();
      setTurnStartedAt(startedAt);
      const result = await connection.prompt(
        sessionId,
        encoded === undefined ? [{ type: "text", text }] : promptBlocks(encoded),
      );
      if (core.done) return;
      flush();
      if (result.isErr()) {
        if (core.phase !== "exited") notice("error", result.error.message);
      } else {
        const stop = STOP_NOTICES[result.value];
        if (stop !== undefined) notice(stop.level, stop.text);
        opts.current.onTurn?.(
          turnTelemetry(
            core.transcript.entries.slice(before),
            result.value,
            Date.now() - startedAt,
          ),
        );
      }
      flush();
      move({ type: "turnEnded" });
      setTurnStartedAt(undefined);
    },
    [core, flush, push, notice, move],
  );

  const setMode = useCallback(
    async (modeId: string) => {
      const sessionId = core.transcript.sessionId;
      if (core.connection === undefined || sessionId === undefined) return;
      const result = await core.connection.setMode(sessionId, modeId);
      if (result.isErr()) notice("warn", result.error.message);
      else push({ type: "details", currentModeId: modeId });
    },
    [core, push, notice],
  );

  const setConfig = useCallback(
    async (configId: string, value: string) => {
      const sessionId = core.transcript.sessionId;
      if (core.connection === undefined || sessionId === undefined) return;
      const result = await core.connection.setConfigOption(sessionId, configId, value);
      if (result.isErr()) {
        notice("warn", result.error.message);
        return;
      }
      push({
        type: "details",
        configOptions: core.transcript.configOptions.map((option) =>
          option.id === configId ? { ...option, currentValue: value } : option,
        ),
      });
    },
    [core, push, notice],
  );

  const openPicker = useCallback(
    (picker: PickerState) => setScreen({ kind: "picker", ...picker }),
    [],
  );

  const clientCommand = useCallback(
    (name: string): boolean => {
      const state = core.transcript;
      if (name === "/exit") {
        void finish(ok(undefined));
        return true;
      }
      if (name === "/sessions") {
        void (async () => {
          const result = await core.connection?.listSessions();
          if (result === undefined || result.isErr()) {
            notice("warn", result?.error.message ?? "Sem conexão com o agente.");
            return;
          }
          openPicker({
            title: "Sessões",
            items: result.value.map((session) => ({
              label: session.title ?? session.sessionId,
              value: session.sessionId,
              ...(session.updatedAt === undefined ? {} : { hint: session.updatedAt }),
            })),
            apply: (sessionId) => {
              setScreen({ kind: "chat" });
              if (core.connection !== undefined)
                void open(core.connection, { kind: "load", sessionId });
            },
          });
        })();
        return true;
      }
      if (name === "/mode" && state.modes.length > 0) {
        openPicker({
          title: "Modo",
          items: state.modes.map((mode) => ({ label: mode.name, value: mode.id })),
          apply: (id) => {
            setScreen({ kind: "chat" });
            void setMode(id);
          },
        });
        return true;
      }
      const model = modelOption(state);
      if (name === "/model" && model !== undefined) {
        openPicker({
          title: "Modelo",
          items: model.options.map((choice) => ({
            label: choice.name,
            value: choice.value,
            ...(choice.description === undefined ? {} : { hint: choice.description }),
          })),
          apply: (value) => {
            setScreen({ kind: "chat" });
            void setConfig(model.id, value);
          },
        });
        return true;
      }
      return false;
    },
    [core, finish, notice, open, openPicker, setMode, setConfig],
  );

  const submit = useCallback(
    (text: string, encoded?: EncodedPrompt): void | false => {
      if (core.phase === "authenticating" || core.phase === "starting") return false;
      const name = text.trim().split(/\s/u, 1)[0] ?? "";
      if (name.startsWith("/") && text.trim() === name && clientCommand(name)) return undefined;
      const step = nextPhase(core.phase, { type: "submit" });
      if (!step.effects.includes("sendPrompt")) return false;
      core.phase = step.phase;
      setPhaseState(step.phase);
      void runTurn(text, encoded);
      return undefined;
    },
    [core, clientCommand, runTurn],
  );

  submitRef.current = submit;

  const back = useCallback(() => {
    if (screen.kind !== "picker") move({ type: "interrupt" });
    else if (screen.cancel !== undefined) screen.cancel();
    else setScreen({ kind: "chat" });
  }, [screen, move]);

  const answerPermission = useCallback(
    (optionId: string) => {
      const item = visible(core.queue);
      if (item === undefined) return;
      core.queue = answered(core.queue);
      item.resolve({ outcome: { outcome: "selected", optionId } });
      showPermission();
    },
    [core, showPermission],
  );

  const authenticate = useCallback(
    (methodId: string) => {
      const connection = core.connection;
      if (connection === undefined) return;
      void (async () => {
        const result = await connection.authenticate(methodId);
        if (result.isErr()) {
          move({ type: "authFailed" });
          setScreen((current) =>
            current.kind === "auth" ? { ...current, error: result.error.message } : current,
          );
          return;
        }
        await open(connection, opts.current.open ?? { kind: "new" });
      })();
    },
    [core, move, open],
  );

  const restart = useCallback(() => {
    void begin(core.transcript.sessionId);
  }, [core, begin]);

  // Leaving after a failure ends with that failure, so the command exits with its code.
  const exit = useCallback(
    () => void finish(screen.kind === "failed" ? err(screen.error) : ok(undefined)),
    [finish, screen],
  );

  const cycleMode = useCallback(() => {
    const { modes, currentModeId } = core.transcript;
    if (modes.length < 2 || core.phase === "starting") return;
    const index = modes.findIndex((mode) => mode.id === currentModeId);
    const next = modes[(index + 1) % modes.length];
    if (next !== undefined) void setMode(next.id);
  }, [core, setMode]);

  const commands = [
    "/exit",
    "/sessions",
    ...(transcript.modes.length > 0 ? ["/mode"] : []),
    ...(modelOption(transcript) === undefined ? [] : ["/model"]),
  ];

  return {
    screen,
    transcript,
    phase,
    permission,
    turnStartedAt,
    submit,
    back,
    answerPermission,
    authenticate,
    restart,
    exit,
    cycleMode,
    commands,
  };
};
