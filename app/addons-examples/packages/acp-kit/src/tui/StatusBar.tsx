import { Text } from "@modular-cli/tui-components";
import { sanitizeAgentText } from "../domain/text/sanitize.js";
import type { TranscriptState } from "../domain/transcript/transcript.js";

/** The model option the agent offers, if any (REQ-AGENT-09). */
export const modelOption = (state: TranscriptState) =>
  state.configOptions.find((option) => option.category === "model" || option.id === "model");

/** Agent name, current mode and model on one line (REQ-AGENT-09). */
export const StatusBar = ({
  agentName,
  state,
}: {
  readonly agentName: string;
  readonly state: TranscriptState;
}) => {
  const mode = state.modes.find((candidate) => candidate.id === state.currentModeId);
  const model = modelOption(state);
  const modelName = model?.options.find((choice) => choice.value === model.currentValue)?.name;
  const parts = [
    agentName,
    ...(mode === undefined ? [] : [`modo: ${mode.name}`]),
    ...(modelName === undefined ? [] : [`modelo: ${modelName}`]),
  ];
  return <Text tone="text.muted">{sanitizeAgentText(parts.join(" · "))}</Text>;
};
