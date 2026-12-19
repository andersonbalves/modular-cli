import type { TranscriptEntry } from "../transcript/transcript.js";

/** What a turn reports: counts and the stop reason, never any text (REQ-AGENT-13). */
export interface TurnTelemetry {
  readonly stopReason: string;
  readonly durationMs: number;
  readonly messages: number;
  readonly thoughts: number;
  readonly toolCalls: number;
  readonly toolCallsFailed: number;
}

/** Counts the entries added during a turn; `entries` are the ones created since the prompt was sent. */
export const turnTelemetry = (
  entries: readonly TranscriptEntry[],
  stopReason: string,
  durationMs: number,
): TurnTelemetry => ({
  stopReason,
  durationMs: Math.max(0, Math.round(durationMs)),
  messages: entries.filter((entry) => entry.kind === "agent").length,
  thoughts: entries.filter((entry) => entry.kind === "thought").length,
  toolCalls: entries.filter((entry) => entry.kind === "toolCall").length,
  toolCallsFailed: entries.filter((entry) => entry.kind === "toolCall" && entry.status === "failed")
    .length,
});
