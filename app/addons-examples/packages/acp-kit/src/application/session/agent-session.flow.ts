import {
  RequestError,
  type ContentBlock,
  type RequestPermissionRequest,
  type RequestPermissionResponse,
} from "@agentclientprotocol/sdk";
import {
  sdkErrors,
  type CliError,
  type ProcessExit,
  type ProcessHandle,
  type ProcessPort,
} from "@modular-cli/sdk";
import { err, errAsync, ok, okAsync, ResultAsync, type Result } from "neverthrow";
import { connectAcp } from "../../adapters/outbound/acp-connection.js";
import { sanitizeAgentText } from "../../domain/text/sanitize.js";
import type { AgentMode, ConfigOption } from "../../domain/transcript/transcript.js";
import { decodeConfigOptions, decodeModes } from "./decode-session.js";

/** How to start the agent (REQ-AGENT-01). */
export interface AgentStart {
  /** Name shown to people and put in errors. */
  readonly agentName: string;
  readonly executable: string;
  readonly args: readonly string[];
  /** Absolute path of the executable; its file name must be the granted executable. */
  readonly path?: string;
  readonly cwd: string;
  readonly client: { readonly name: string; readonly version: string };
  /**
   * How long the agent has to answer `initialize`, in ms.
   *
   * @defaultValue `30000`
   */
  readonly startTimeoutMs?: number;
  /** Kills the agent when it aborts. */
  readonly signal?: AbortSignal;
}

export interface SessionOpened {
  readonly sessionId: string;
  readonly modes?: readonly AgentMode[];
  readonly currentModeId?: string | undefined;
  readonly configOptions?: readonly ConfigOption[];
}

export interface AgentCallbacks {
  /** A session was opened; updates for it follow. For a loaded session this comes before the replay. */
  onOpened(session: SessionOpened): void;
  /** Modes and config options of a loaded session, known after the replay. */
  onDetails?(session: SessionOpened): void;
  onUpdate(sessionId: string, update: unknown): void;
  onPermission(request: RequestPermissionRequest): Promise<RequestPermissionResponse>;
  /** The process ended without the client asking for it (REQ-AGENT-11). */
  onExit(exit: ProcessExit, stderr: readonly string[]): void;
  onExtNotification?(method: string, params: Record<string, unknown>): void;
  onExtRequest?(method: string, params: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** Debug note without any message content (REQ-AGENT-12). */
  debug?(message: string): void;
}

export interface AuthMethod {
  readonly id: string;
  readonly name: string;
  readonly description: string | undefined;
}

export interface AgentInfo {
  readonly loadSession: boolean;
  readonly listSessions: boolean;
  readonly closeSession: boolean;
  /** `agentCapabilities._meta`, for wrappers that read vendor flags. */
  readonly meta: Readonly<Record<string, unknown>>;
  readonly authMethods: readonly AuthMethod[];
}

export type OpenHow =
  | { readonly kind: "new" }
  | { readonly kind: "load"; readonly sessionId: string }
  | { readonly kind: "continue" };

export type OpenResult =
  | ({ readonly kind: "opened" } & SessionOpened)
  | { readonly kind: "needsAuth"; readonly methods: readonly AuthMethod[] };

export interface SessionSummary {
  readonly sessionId: string;
  readonly title: string | undefined;
  readonly updatedAt: string | undefined;
}

/** A request the agent answered with an error: only its message is useful to the view. */
export interface AgentRequestError {
  readonly message: string;
}

export interface AgentConnection {
  readonly info: AgentInfo;
  /** The last lines the agent wrote to stderr, sanitized. */
  stderrTail(): readonly string[];
  openSession(how: OpenHow): ResultAsync<OpenResult, CliError>;
  authenticate(methodId: string): ResultAsync<void, CliError>;
  listSessions(): ResultAsync<readonly SessionSummary[], CliError>;
  /** Sends `session/prompt`; resolves when the turn ends, with its stop reason. */
  prompt(sessionId: string, blocks: readonly ContentBlock[]): ResultAsync<string, CliError>;
  /** Sends `session/cancel`. */
  cancel(sessionId: string): void;
  setMode(sessionId: string, modeId: string): ResultAsync<void, AgentRequestError>;
  setConfigOption(
    sessionId: string,
    configId: string,
    value: string,
  ): ResultAsync<void, AgentRequestError>;
  extNotify(method: string, params: Record<string, unknown>): Promise<void>;
  extRequest(method: string, params: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** Closes the session when supported, then kills the process. Safe to call twice. */
  close(sessionId?: string): Promise<void>;
  readonly exited: Promise<ProcessExit>;
}

const TAIL = 20;
const DEFAULT_TIMEOUT_MS = 30_000;

export const describeExit = (exit: ProcessExit): string =>
  exit.signal === null ? `código ${exit.code ?? "?"}` : `sinal ${exit.signal}`;

const messageOf = (error: unknown): string =>
  sanitizeAgentText(error instanceof Error ? error.message : String(error));

const isAuthRequired = (error: unknown): boolean =>
  error instanceof RequestError && error.code === RequestError.authRequired().code;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Starts the agent through the process port and completes the ACP handshake (REQ-AGENT-01).
 * Failures: denied or missing executable (from the port), `AGENT_START_FAILED`, `AGENT_TIMEOUT` and
 * `AGENT_INCOMPATIBLE`; in each case the process is gone when the result arrives.
 */
export const startAgent = (
  deps: { readonly process: ProcessPort },
  start: AgentStart,
  callbacks: AgentCallbacks,
): ResultAsync<AgentConnection, CliError> =>
  deps.process
    .spawn(start.executable, start.args, {
      cwd: start.cwd,
      ...(start.path === undefined ? {} : { path: start.path }),
      ...(start.signal === undefined ? {} : { signal: start.signal }),
    })
    .andThen((handle) => handshake(handle, start, callbacks));

const handshake = (
  handle: ProcessHandle,
  start: AgentStart,
  callbacks: AgentCallbacks,
): ResultAsync<AgentConnection, CliError> => {
  const tail: string[] = [];
  void (async () => {
    for await (const line of handle.stderrLines) {
      tail.push(sanitizeAgentText(line));
      if (tail.length > TAIL) tail.shift();
    }
  })();

  let opened: string | undefined;
  const early: { sessionId: string; update: unknown }[] = [];
  let closing = false;
  let exitedMidSession: ProcessExit | undefined;

  const deliver = (sessionId: string, update: unknown): void => {
    if (opened === sessionId) callbacks.onUpdate(sessionId, update);
    else early.push({ sessionId, update });
  };
  const open = (session: SessionOpened, announce: boolean): void => {
    opened = session.sessionId;
    if (announce) callbacks.onOpened(session);
    for (const item of early.splice(0)) {
      if (item.sessionId === session.sessionId) callbacks.onUpdate(item.sessionId, item.update);
    }
  };

  const connection = connectAcp(handle, {
    sessionUpdate: (sessionId, update) => {
      deliver(sessionId, update);
    },
    requestPermission: (request) => callbacks.onPermission(request),
    ...(callbacks.debug === undefined ? {} : { debug: callbacks.debug }),
    ...(callbacks.onExtNotification === undefined
      ? {}
      : { extNotification: callbacks.onExtNotification }),
    ...(callbacks.onExtRequest === undefined ? {} : { extMethod: callbacks.onExtRequest }),
  });

  void handle.exited.then((exit) => {
    exitedMidSession = exit;
    if (!closing) callbacks.onExit(exit, [...tail]);
  });

  const failStart = (cause?: unknown): CliError =>
    sdkErrors.agentStartFailed(start.agentName, cause);

  const timeoutMs = start.startTimeoutMs ?? DEFAULT_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), timeoutMs);
  });
  const died = handle.exited.then((exit) => ({ exit }));

  const initialize = connection
    .initialize({
      protocolVersion: 1,
      clientCapabilities: { fs: { readTextFile: false, writeTextFile: false }, terminal: false },
      clientInfo: { name: start.client.name, version: start.client.version },
    })
    .then((response) => ({ response }));

  return ResultAsync.fromPromise(
    Promise.race([initialize, died, timeout]).finally(() => clearTimeout(timer)),
    (cause) => failStart(cause),
  ).andThen((outcome): ResultAsync<AgentConnection, CliError> => {
    if (outcome === "timeout") {
      handle.kill();
      return errAsync(sdkErrors.agentTimeout(start.agentName, Math.round(timeoutMs / 1000)));
    }
    if ("exit" in outcome) {
      return errAsync(failStart({ status: describeExit(outcome.exit), stderr: [...tail] }));
    }
    const { response } = outcome;
    if (response.protocolVersion !== 1) {
      handle.kill();
      return errAsync(sdkErrors.agentIncompatible(start.agentName, response.protocolVersion));
    }
    const capabilities = response.agentCapabilities ?? {};
    const sessionCaps = isRecord(capabilities.sessionCapabilities)
      ? capabilities.sessionCapabilities
      : {};
    const info: AgentInfo = {
      loadSession: capabilities.loadSession === true,
      listSessions: "list" in sessionCaps,
      closeSession: "close" in sessionCaps,
      meta: isRecord(capabilities._meta) ? capabilities._meta : {},
      authMethods: (response.authMethods ?? []).map((method) => ({
        id: method.id,
        name: sanitizeAgentText(method.name),
        description:
          method.description === null || method.description === undefined
            ? undefined
            : sanitizeAgentText(method.description),
      })),
    };

    return okAsync(
      buildConnection({
        connection,
        handle,
        info,
        start,
        tail,
        callbacks,
        state: {
          get opened() {
            return opened;
          },
          get exited() {
            return exitedMidSession;
          },
          markClosing: () => {
            closing = true;
          },
          open,
        },
      }),
    );
  });
};

interface Shared {
  readonly opened: string | undefined;
  readonly exited: ProcessExit | undefined;
  markClosing(): void;
  open(session: SessionOpened, announce: boolean): void;
}

const detailsOf = (response: {
  modes?: unknown;
  configOptions?: unknown;
}): Omit<SessionOpened, "sessionId"> => {
  const modes = decodeModes(response.modes);
  const configOptions = decodeConfigOptions(response.configOptions);
  return {
    ...(modes === undefined ? {} : { modes: modes.modes, currentModeId: modes.currentModeId }),
    ...(configOptions === undefined ? {} : { configOptions }),
  };
};

const buildConnection = (input: {
  readonly connection: ReturnType<typeof connectAcp>;
  readonly handle: ProcessHandle;
  readonly info: AgentInfo;
  readonly start: AgentStart;
  readonly tail: readonly string[];
  readonly callbacks: AgentCallbacks;
  readonly state: Shared;
}): AgentConnection => {
  const { connection, handle, info, start, tail, callbacks, state } = input;
  const agentExited = (): CliError =>
    sdkErrors.agentExited(
      start.agentName,
      state.exited === undefined ? "desconhecido" : describeExit(state.exited),
    );
  const failed = (cause: unknown): CliError =>
    state.exited === undefined ? sdkErrors.unexpectedFailure("o agente", cause) : agentExited();

  const loadInto = (sessionId: string): ResultAsync<OpenResult, CliError> => {
    if (!info.loadSession) {
      return errAsync(sdkErrors.agentUnsupported(start.agentName, "retomar sessões"));
    }
    // The replay arrives before the response, so the transcript must already be open.
    state.open({ sessionId }, true);
    return new ResultAsync(
      connection.loadSession({ sessionId, cwd: start.cwd, mcpServers: [] }).then(
        (response): Result<OpenResult, CliError> => {
          const session: SessionOpened = { sessionId, ...detailsOf(response) };
          callbacks.onDetails?.(session);
          return ok({ kind: "opened", ...session });
        },
        (cause): Result<OpenResult, CliError> =>
          isAuthRequired(cause)
            ? ok({ kind: "needsAuth", methods: info.authMethods })
            : state.exited !== undefined
              ? errResult(agentExited())
              : errResult(sdkErrors.agentSessionNotFound(start.agentName, sessionId)),
      ),
    );
  };

  const createNew = (): ResultAsync<OpenResult, CliError> =>
    new ResultAsync(
      connection.newSession({ cwd: start.cwd, mcpServers: [] }).then(
        (response): Result<OpenResult, CliError> => {
          const session: SessionOpened = { sessionId: response.sessionId, ...detailsOf(response) };
          state.open(session, true);
          return ok({ kind: "opened", ...session });
        },
        (cause): Result<OpenResult, CliError> =>
          isAuthRequired(cause)
            ? ok({ kind: "needsAuth", methods: info.authMethods })
            : errResult(failed(cause)),
      ),
    );

  const list = (): ResultAsync<readonly SessionSummary[], CliError> => {
    if (!info.listSessions) {
      return errAsync(sdkErrors.agentUnsupported(start.agentName, "listar sessões"));
    }
    return ResultAsync.fromPromise(connection.listSessions({ cwd: start.cwd }), failed).map(
      (response) =>
        response.sessions
          .map((session) => ({
            sessionId: session.sessionId,
            title:
              session.title === null || session.title === undefined
                ? undefined
                : sanitizeAgentText(session.title),
            updatedAt:
              session.updatedAt === null || session.updatedAt === undefined
                ? undefined
                : session.updatedAt,
          }))
          .toSorted((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "")),
    );
  };

  const request = <T>(run: () => Promise<T>): ResultAsync<void, AgentRequestError> =>
    ResultAsync.fromPromise(run(), (cause) => ({ message: messageOf(cause) })).map(() => undefined);

  return {
    info,
    stderrTail: () => [...tail],
    exited: handle.exited,
    openSession: (how) => {
      if (how.kind === "new") return createNew();
      if (how.kind === "load") return loadInto(how.sessionId);
      if (!info.listSessions || !info.loadSession) return createNew();
      return list().andThen((sessions) => {
        const latest = sessions[0];
        return latest === undefined ? createNew() : loadInto(latest.sessionId);
      });
    },
    authenticate: (methodId) =>
      ResultAsync.fromPromise(connection.authenticate({ methodId }), () =>
        sdkErrors.agentAuthFailed(start.agentName),
      ).map(() => undefined),
    listSessions: list,
    prompt: (sessionId, blocks) =>
      ResultAsync.fromPromise(connection.prompt({ sessionId, prompt: [...blocks] }), failed).map(
        (response) => response.stopReason,
      ),
    cancel: (sessionId) => {
      void connection.cancel({ sessionId }).catch(() => undefined);
    },
    setMode: (sessionId, modeId) => request(() => connection.setSessionMode({ sessionId, modeId })),
    setConfigOption: (sessionId, configId, value) =>
      request(() => connection.setSessionConfigOption({ sessionId, configId, value })),
    extNotify: (method, params) => connection.extNotification(method, params),
    extRequest: (method, params) => connection.extMethod(method, params),
    close: async (sessionId) => {
      state.markClosing();
      if (sessionId !== undefined && info.closeSession && state.exited === undefined) {
        await connection.closeSession({ sessionId }).catch(() => undefined);
      }
      handle.kill();
      await handle.exited;
    },
  };
};

const errResult = (error: CliError): Result<never, CliError> => err(error);
