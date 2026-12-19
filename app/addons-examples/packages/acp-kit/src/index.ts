// @modular-cli/acp-kit: an example library with a client for ACP agents and the chat view that wraps one (ADR 0023, ADR 0024).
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
export {
  answered,
  autoCancelsPermissions,
  cancelAll,
  emptyQueue,
  enqueue,
  nextPhase,
  visible,
  type PermissionQueue,
  type PhaseStep,
  type SessionEffect,
  type SessionEvent,
  type SessionPhase,
} from "./domain/session/session.state.js";
export {
  encodeMentions,
  promptBlocks,
  type EncodedPrompt,
  type MentionEncoder,
  type MentionEncoding,
  type MentionSpan,
  type ResourceLink,
} from "./domain/mentions/mentions.js";
export { turnTelemetry, type TurnTelemetry } from "./domain/telemetry/telemetry.js";
export { sanitizeAgentText } from "./domain/text/sanitize.js";
export {
  startAgent,
  type AgentCallbacks,
  type AgentConnection,
  type AgentInfo,
  type AgentStart,
  type AuthMethod,
  type OpenHow,
  type OpenResult,
  type SessionOpened,
  type SessionSummary,
} from "./application/session/agent-session.flow.js";
export type { AgentExtension, MentionItem } from "./application/session/extension.js";
export { AgentChatView, type AgentChatViewProps } from "./tui/AgentChatView.js";
export type { OpenChoice } from "./tui/useAgentSession.js";
export { ToolCallCard } from "./tui/ToolCallCard.js";
export { PermissionPrompt } from "./tui/PermissionPrompt.js";
export { StatusBar } from "./tui/StatusBar.js";
