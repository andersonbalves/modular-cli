/** What a wrapper adds to plain ACP (design D7). Every member is optional: without one, the client is plain ACP. */
export interface AgentExtension {
  /** A notification with a method outside the protocol (for example `_cognition.ai/output`). */
  onExtNotification?(method: string, params: Record<string, unknown>): void;
  /** A request with a method outside the protocol; the answer goes back to the agent. */
  onExtRequest?(method: string, params: Record<string, unknown>): Promise<Record<string, unknown>>;
}
