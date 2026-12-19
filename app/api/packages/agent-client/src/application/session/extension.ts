import type { MentionEncoding } from "../../domain/mentions/mentions.js";

/** An `@` completion: `label` is what follows `@` in the text, such as a relative path. */
export interface MentionItem {
  readonly label: string;
  /** Muted text after the label, such as the kind of entry. */
  readonly detail?: string;
}

/** What a wrapper adds to plain ACP (design D7). Every member is optional: without one, the client is plain ACP. */
export interface AgentExtension {
  /** A notification with a method outside the protocol (for example `_cognition.ai/output`). */
  onExtNotification?(method: string, params: Record<string, unknown>): void;
  /** A request with a method outside the protocol; the answer goes back to the agent. */
  onExtRequest?(method: string, params: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** `@` completion and how an accepted item is sent (REQ-AGENT-10); without it, `@` text goes as typed. */
  mentions?: {
    search(query: string, signal: AbortSignal): Promise<readonly MentionItem[]>;
    encode(item: MentionItem): MentionEncoding;
  };
}
