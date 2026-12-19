import { Collapsible, DiffView, Text } from "@modular-cli/tui-components";
import { Box } from "ink";
import { sanitizeAgentText } from "../domain/text/sanitize.js";
import type { ToolContent, TranscriptEntry } from "../domain/transcript/transcript.js";

type ToolCallEntry = Extract<TranscriptEntry, { kind: "toolCall" }>;

const SYMBOL = { pending: "○", in_progress: "◐", completed: "✓", failed: "✗" } as const;
const TONE = {
  pending: "text.muted",
  in_progress: "status.info",
  completed: "status.success",
  failed: "status.error",
} as const;
const TEXT_LINES = 8;

const ContentView = ({ content }: { readonly content: ToolContent }) => {
  if (content.kind === "diff") {
    return <DiffView path={content.path} oldText={content.oldText} newText={content.newText} />;
  }
  if (content.kind === "terminal")
    return <Text tone="text.muted">terminal {content.terminalId}</Text>;
  const lines = sanitizeAgentText(content.text).split("\n");
  return (
    <Box flexDirection="column">
      <Text tone="text.secondary">{lines.slice(0, TEXT_LINES).join("\n")}</Text>
      {lines.length > TEXT_LINES ? (
        <Text tone="text.muted">… +{lines.length - TEXT_LINES} linhas</Text>
      ) : null}
    </Box>
  );
};

/** One tool call: kind, title, status symbol, file locations and its content (REQ-AGENT-05). */
export const ToolCallCard = ({ entry }: { readonly entry: ToolCallEntry }) => {
  const title = sanitizeAgentText(entry.title);
  const kind = entry.toolKind === undefined ? "" : `${sanitizeAgentText(entry.toolKind)} `;
  const paths = [
    ...new Set([
      ...entry.locations,
      ...entry.content.flatMap((content) => (content.kind === "diff" ? [content.path] : [])),
    ]),
  ];
  return (
    <Box flexDirection="column">
      <Text tone={TONE[entry.status]}>
        {SYMBOL[entry.status]} {kind}
        {title}
      </Text>
      {paths.length > 0 ? (
        <Text tone="text.muted">{`  ${paths.map(sanitizeAgentText).join(", ")}`}</Text>
      ) : null}
      {entry.content.map((content, index) => (
        <Box key={index} paddingLeft={2}>
          <ContentView content={content} />
        </Box>
      ))}
    </Box>
  );
};

/** The collapsed marker of a thought (REQ-AGENT-05): thoughts are never expanded in the scrollback. */
export const ThoughtLine = ({ text }: { readonly text: string }) => (
  <Collapsible
    summary="pensamento"
    expanded={false}
    hiddenLines={sanitizeAgentText(text).split("\n").length}
  />
);
