import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";

/** `committing` belongs to the commit flow alone; `finalized` handles are never reused. */
export type HandleState = "open" | "committing" | "finalized";

export type HandleEvent = "commit" | "abort";

export interface HandleOwnership {
  readonly ownerId: string;
  readonly state: HandleState;
}

/** `claimed` grants the caller the one transition out of `open`; `noop` is an idempotent abort. */
export type Transition =
  | { readonly kind: "claimed"; readonly state: Exclude<HandleState, "open"> }
  | { readonly kind: "noop" };

const invalidHandle = (id: string): CliError =>
  cliError.conflict(
    "INVALID_PREPARED_OPERATION",
    `A operação preparada ${id} não é válida para este comando ou já foi finalizada.`,
    { details: { id } },
  );

/**
 * Decides who may act on a prepared operation (REQ-MOD-06). The caller must apply a `claimed`
 * state before any `await`, otherwise two contenders could claim the same open handle.
 */
export const reserve = (
  id: string,
  entry: HandleOwnership | undefined,
  ownerId: string,
  event: HandleEvent,
): Result<Transition, CliError> => {
  if (entry === undefined) {
    return event === "abort" ? ok({ kind: "noop" }) : err(invalidHandle(id));
  }
  if (entry.ownerId !== ownerId) return err(invalidHandle(id));
  if (entry.state !== "open") {
    return event === "abort" ? ok({ kind: "noop" }) : err(invalidHandle(id));
  }
  return ok({ kind: "claimed", state: event === "commit" ? "committing" : "finalized" });
};
