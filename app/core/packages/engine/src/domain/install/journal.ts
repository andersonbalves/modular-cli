/** Recovery operations are safe to repeat after interruption at any step. */
export type JournalResolution =
  | { readonly action: "complete"; readonly generation: number }
  | { readonly action: "discard"; readonly generation: number; readonly removeTarget: boolean };

export const resolveJournal = (
  current: number | undefined,
  target: number,
  operation: "staged" | "rollback",
): JournalResolution =>
  current === target
    ? { action: "complete", generation: target }
    : { action: "discard", generation: target, removeTarget: operation === "staged" };

/** Idempotent desired values for the shell to persist after a pointer switch. */
export const applyJournal = <State, Cache, Secrets extends Readonly<Record<string, unknown>>>(
  desired: {
    readonly state: State;
    readonly cache: Cache;
    readonly removeSecrets: readonly string[];
  },
  secrets: Secrets,
): {
  readonly state: State;
  readonly cache: Cache;
  readonly secrets: Readonly<Record<string, unknown>>;
} => {
  const remaining: Record<string, unknown> = { ...secrets };
  for (const key of desired.removeSecrets) delete remaining[key];
  return { state: desired.state, cache: desired.cache, secrets: remaining };
};
