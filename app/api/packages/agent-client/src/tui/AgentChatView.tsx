import type { ProcessPort } from "@modular-cli/sdk";
import type { CliError } from "@modular-cli/sdk";
import {
  KeyHintBar,
  Markdown,
  PromptInput,
  SelectList,
  Spinner,
  StatusAlert,
  TaskList,
  Text,
  useBackHandler,
  useCancelableAction,
  useKeybindings,
  useScreen,
  type CompletionTrigger,
  type SelectItem,
} from "@modular-cli/tui-components";
import { Box, Static } from "ink";
import type { Result } from "neverthrow";
import { useEffect, useRef, useState } from "react";
import { useAgentSession, type OpenChoice } from "./useAgentSession.js";
import type { AgentExtension, MentionItem } from "../application/session/extension.js";
import { encodeMentions, type MentionSpan } from "../domain/mentions/mentions.js";
import { sanitizeAgentText } from "../domain/text/sanitize.js";
import type { TurnTelemetry } from "../domain/telemetry/telemetry.js";
import type { TranscriptEntry } from "../domain/transcript/transcript.js";
import { PermissionPrompt } from "./PermissionPrompt.js";
import { StatusBar } from "./StatusBar.js";
import { ThoughtLine, ToolCallCard } from "./ToolCallCard.js";
import { TranscriptViewport } from "./TranscriptViewport.js";

/** Entries a full-screen transcript keeps rendered. */
// shortcut: older entries cannot be scrolled back to; virtualize the list if long sessions need them.
const FULL_SCREEN_ENTRIES = 200;

export interface AgentChatViewProps {
  /** The `process` port of the addon context. */
  readonly process: ProcessPort;
  /** Name shown to people. */
  readonly agentName: string;
  /** The executable to start (it must be granted in the manifest) and its arguments. */
  readonly start: {
    readonly executable: string;
    readonly args: readonly string[];
    readonly path?: string;
  };
  /** Working directory of the agent's sessions, usually `context.config.getCwd()`. */
  readonly cwd: string;
  /** How the client introduces itself to the agent in `initialize`. */
  readonly client: { readonly name: string; readonly version: string };
  /**
   * How the session opens.
   *
   * @defaultValue `{ kind: "new" }`
   */
  readonly open?: OpenChoice;
  /** Sent as the first turn once the session is open. */
  readonly initialPrompt?: string;
  /** What the wrapper adds to plain ACP. */
  readonly extension?: AgentExtension;
  /**
   * How long the agent has to answer `initialize`, in ms; past it the view fails with `NETWORK/AGENT_TIMEOUT`.
   *
   * @defaultValue `30000`
   */
  readonly startTimeoutMs?: number;
  /** Minimum time between redraws caused by the stream, in ms. */
  readonly flushMs?: number;
  /** Called once when the view ends: `ok` after `/exit`, `err` `CANCELLED` after `ctrl+c`. */
  readonly onDone: (result: Result<void, CliError>) => void;
  /** Called when a turn ends, with counts only. */
  readonly onTurn?: (telemetry: TurnTelemetry) => void;
}

const PLAN_STATUS = { pending: "pending", in_progress: "running", completed: "done" } as const;
const LEVEL = { info: "info", warn: "warning", error: "error" } as const;

const EntryView = ({ entry }: { readonly entry: TranscriptEntry }) => {
  switch (entry.kind) {
    case "user":
      return <Text tone="text.secondary">{`❭ ${sanitizeAgentText(entry.text)}`}</Text>;
    case "agent":
      return <Markdown>{sanitizeAgentText(entry.text)}</Markdown>;
    case "thought":
      return <ThoughtLine text={entry.text} />;
    case "toolCall":
      return <ToolCallCard entry={entry} />;
    case "plan":
      return (
        <TaskList
          items={entry.items.map((item) => ({
            text: sanitizeAgentText(item.content),
            status: PLAN_STATUS[item.status],
          }))}
        />
      );
    case "notice":
      return <StatusAlert kind={LEVEL[entry.level]}>{sanitizeAgentText(entry.text)}</StatusAlert>;
  }
};

/** An entry no longer changes once something follows it, except a tool call that is still running. */
const settled = (entries: readonly TranscriptEntry[], index: number): boolean => {
  const entry = entries[index];
  if (entry === undefined || index === entries.length - 1) return false;
  return entry.kind !== "toolCall" || entry.status === "completed" || entry.status === "failed";
};

const settledCount = (entries: readonly TranscriptEntry[]): number => {
  let count = 0;
  while (settled(entries, count)) count += 1;
  return count;
};

const WorkingLine = ({ since }: { readonly since: number }) => {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <Spinner label={`trabalhando… ${Math.max(0, Math.floor((now - since) / 1000))}s`} />;
};

/**
 * The chat of an ACP agent: transcript, prompt, permissions, modes and the working line (REQ-AGENT-05..09).
 * Inline, finished entries go to `Static` so they are never redrawn; full screen, the transcript scrolls
 * above a fixed footer (REQ-AGENT-14). The stream is flushed at most every `flushMs`.
 */
export const AgentChatView = (props: AgentChatViewProps) => {
  const { signal } = useCancelableAction("agent-client");
  const session = useAgentSession({ ...props, signal });
  // Every item offered by `@`, by the text it inserts: a label still whole in the text is a mention.
  const offered = useRef(new Map<string, MentionItem>());
  const { screen, transcript, phase, permission } = session;
  const { fullScreen, rows } = useScreen();

  useBackHandler(session.back, screen.kind === "chat" || screen.kind === "picker");
  useKeybindings({ "shift+tab": session.cycleMode });

  if (screen.kind === "starting") return <Spinner label={`iniciando ${props.agentName}…`} />;

  if (screen.kind === "auth") {
    const items: SelectItem<string>[] = screen.methods.map((method) => ({
      label: method.name,
      value: method.id,
      ...(method.description === undefined ? {} : { hint: method.description }),
    }));
    return (
      <Box flexDirection="column">
        <Text>{`${props.agentName} precisa de login. Escolha um método:`}</Text>
        {screen.error === undefined ? null : <StatusAlert kind="error">{screen.error}</StatusAlert>}
        <SelectList items={items} onSelect={session.authenticate} />
      </Box>
    );
  }

  if (screen.kind === "failed") {
    return (
      <Box flexDirection="column">
        <StatusAlert kind="error">{`${screen.error.category}/${screen.error.code}: ${screen.error.message}`}</StatusAlert>
        {screen.error.hint === undefined ? null : (
          <Text tone="text.muted">{`Dica: ${screen.error.hint}`}</Text>
        )}
        {screen.stderr.map((line, index) => (
          <Text key={index} tone="text.muted">{`  ${line}`}</Text>
        ))}
        <SelectList
          items={[
            { label: "Reiniciar", value: "restart" },
            { label: "Sair", value: "exit" },
          ]}
          onSelect={(value) => (value === "restart" ? session.restart() : session.exit())}
        />
      </Box>
    );
  }

  const mentions = props.extension?.mentions;
  const submit = (text: string): void | false => {
    if (mentions === undefined) return session.submit(text);
    const spans: MentionSpan<MentionItem>[] = [...offered.current]
      .map(([label, item]) => ({ label, item, at: text.indexOf(label) }))
      .filter((span) => span.at >= 0)
      .toSorted((a, b) => a.at - b.at);
    const encoded = encodeMentions(text, spans, (span) => mentions.encode(span.item));
    return session.submit(text, encoded);
  };
  const entries = transcript.entries;
  const done = settledCount(entries);
  const triggers: CompletionTrigger[] = [
    {
      char: "/",
      atStartOnly: true,
      provider: (query) =>
        Promise.resolve(
          [
            ...session.commands.map((name) => ({ label: name, insertText: name })),
            ...transcript.commands.map((command) => ({
              label: `/${sanitizeAgentText(command.name)}`,
              insertText: `/${command.name}`,
              detail: sanitizeAgentText(command.description),
            })),
          ].filter((item) => item.label.slice(1).startsWith(query)),
        ),
    },
    ...(mentions === undefined
      ? []
      : [
          {
            char: "@",
            provider: async (query: string, signal: AbortSignal) =>
              (await mentions.search(query, signal)).map((item) => {
                offered.current.set(`@${item.label}`, item);
                return {
                  label: `@${sanitizeAgentText(item.label)}`,
                  insertText: `@${item.label}`,
                  ...(item.detail === undefined ? {} : { detail: item.detail }),
                };
              }),
          },
        ]),
  ];

  const working =
    session.turnStartedAt === undefined ? null : <WorkingLine since={session.turnStartedAt} />;
  const footer = (
    <>
      {screen.kind === "picker" ? (
        <Box flexDirection="column">
          <Text tone="accent">{screen.title}</Text>
          <SelectList items={[...screen.items]} onSelect={screen.apply} />
        </Box>
      ) : permission === undefined ? (
        <PromptInput onSubmit={submit} triggers={triggers} placeholder="Mensagem ou /comando" />
      ) : (
        <PermissionPrompt request={permission} onChoose={session.answerPermission} />
      )}
      <StatusBar agentName={props.agentName} state={transcript} />
      <KeyHintBar
        hints={[
          { key: "esc", label: phase === "turn" ? "interromper" : "voltar" },
          ...(fullScreen ? [{ key: "pgup/pgdown", label: "rolar" }] : []),
          { key: "shift+tab", label: "modo" },
          { key: "ctrl+c", label: "sair" },
        ]}
      />
    </>
  );

  // Full screen: the footer stays at the bottom and the transcript scrolls above it (REQ-AGENT-14).
  if (fullScreen) {
    return (
      <Box flexDirection="column" height={rows}>
        <TranscriptViewport active={screen.kind === "chat" && permission === undefined}>
          {entries.slice(-FULL_SCREEN_ENTRIES).map((entry) => (
            <EntryView key={entry.id} entry={entry} />
          ))}
          {working}
        </TranscriptViewport>
        <Box flexDirection="column" flexShrink={0}>
          {footer}
        </Box>
      </Box>
    );
  }

  return (
    <Box flexDirection="column">
      <Static items={entries.slice(0, done)}>
        {(entry) => (
          <Box key={entry.id}>
            <EntryView entry={entry} />
          </Box>
        )}
      </Static>
      {entries.slice(done).map((entry) => (
        <EntryView key={entry.id} entry={entry} />
      ))}
      {working}
      {footer}
    </Box>
  );
};
