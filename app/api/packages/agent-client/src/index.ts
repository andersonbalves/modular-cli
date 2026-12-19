// @modular-cli/agent-client: a client for ACP agents and the chat view that wraps one (ADR 0023).
export {};
export {
  initialTranscript,
  reduceTranscript,
  type AgentCommand,
  type AgentMode,
  type ConfigChoice,
  type ConfigOption,
  type PlanItem,
  type ToolCallStatus,
  type ToolContent,
  type TranscriptEntry,
  type TranscriptEvent,
  type TranscriptState,
} from "./domain/transcript/transcript.js";
