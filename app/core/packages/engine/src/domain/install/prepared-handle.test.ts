import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { reserve, type HandleEvent, type HandleOwnership } from "./prepared-handle.js";

const OWNER = "owner";

const calls = fc.array(
  fc.record({
    ownerId: fc.constantFrom(OWNER, "foreign", ""),
    event: fc.constantFrom<HandleEvent>("commit", "abort"),
  }),
);

describe("REQ-MOD-06 prepared handle ownership", () => {
  test("any call sequence claims an open handle at most once, and only for its owner", () => {
    fc.assert(
      fc.property(calls, (sequence) => {
        let entry: HandleOwnership = { ownerId: OWNER, state: "open" };
        const claimers: string[] = [];
        for (const { ownerId, event } of sequence) {
          const result = reserve("prep-1", entry, ownerId, event);
          if (ownerId !== OWNER) expect(result.isErr()).toBe(true);
          if (result.isOk() && result.value.kind === "claimed") {
            claimers.push(ownerId);
            entry = { ...entry, state: result.value.state };
          }
        }
        const contended = sequence.some((call) => call.ownerId === OWNER);
        expect(claimers).toEqual(contended ? [OWNER] : []);
      }),
    );
  });

  test("an unknown handle cannot be committed but can be aborted", () => {
    expect(reserve("prep-9", undefined, OWNER, "commit")._unsafeUnwrapErr().code).toBe(
      "INVALID_PREPARED_OPERATION",
    );
    expect(reserve("prep-9", undefined, OWNER, "abort")._unsafeUnwrap()).toEqual({ kind: "noop" });
  });
});
