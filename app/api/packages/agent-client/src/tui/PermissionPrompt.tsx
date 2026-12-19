import type { RequestPermissionRequest } from "@agentclientprotocol/sdk";
import { SelectList, Text, type SelectItem } from "@modular-cli/tui-components";
import { Box } from "ink";
import { sanitizeAgentText } from "../domain/text/sanitize.js";
import { initialTranscript, reduceTranscript } from "../domain/transcript/transcript.js";
import { ToolCallCard } from "./ToolCallCard.js";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** A permission request: the tool call, its command when it has one, and the agent's options in order (REQ-AGENT-08). */
export const PermissionPrompt = ({
  request,
  onChoose,
}: {
  readonly request: RequestPermissionRequest;
  /** Called with the id of the option the user picked. */
  readonly onChoose: (optionId: string) => void;
}) => {
  const state = reduceTranscript(
    reduceTranscript(initialTranscript, { type: "opened", sessionId: "p" }),
    {
      type: "update",
      sessionId: "p",
      update: { sessionUpdate: "tool_call", ...request.toolCall },
    },
  );
  const entry = state.entries[0];
  const raw: unknown = request.toolCall.rawInput;
  const command = isRecord(raw) && typeof raw["command"] === "string" ? raw["command"] : undefined;
  const items: SelectItem<string>[] = request.options.map((option) => ({
    label: sanitizeAgentText(option.name),
    value: option.optionId,
    hint: option.kind,
  }));
  return (
    <Box flexDirection="column" borderStyle="round" paddingX={1}>
      <Text tone="status.warning">Permissão solicitada</Text>
      {entry?.kind === "toolCall" ? <ToolCallCard entry={entry} /> : null}
      {command === undefined ? null : (
        <Text tone="text.secondary">{`$ ${sanitizeAgentText(command)}`}</Text>
      )}
      <SelectList items={items} onSelect={onChoose} />
    </Box>
  );
};
