import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { planGeneration, planGenerationCollection } from "./plan-generation.js";
import { applyJournal, resolveJournal } from "./journal.js";

describe("REQ-INST-04/11 generation planning and recovery", () => {
  test("preparation removes only abandoned staging", () => {
    expect(planGeneration(7, ["5", "6", "7", "8.tmp", "notes"])).toEqual({
      next: 8,
      temporary: "8.tmp",
      cleanup: ["8.tmp"],
    });
    expect(planGeneration(undefined, []).next).toBe(1);
  });
  test("collection protects active, rollback and leased generations", () => {
    expect(planGenerationCollection(["1", "2", "3", "4", "5.tmp"], 4, 3, [1])).toEqual(["2"]);
  });
  test("only uncommitted staged targets can be discarded", () => {
    expect(resolveJournal(8, 8, "staged")).toEqual({ action: "complete", generation: 8 });
    expect(resolveJournal(7, 8, "staged")).toEqual({
      action: "discard",
      generation: 8,
      removeTarget: true,
    });
    expect(resolveJournal(7, 6, "rollback")).toEqual({
      action: "discard",
      generation: 6,
      removeTarget: false,
    });
  });
  test("repeating a discard leaves the same remaining generations", () => {
    const recovery = resolveJournal(7, 8, "staged");
    const apply = (generations: readonly number[]) =>
      recovery.action === "discard" && recovery.removeTarget
        ? generations.filter((number) => number !== recovery.generation)
        : generations;
    expect(apply(apply([7, 8]))).toEqual(apply([7, 8]));
  });
  test("replaying committed state, cache and secret deletion is idempotent", () => {
    const desired = { state: { version: 2 }, cache: { version: 2 }, removeSecrets: ["removed"] };
    const once = applyJournal(desired, { removed: "secret", kept: "other" });
    expect(applyJournal(desired, once.secrets)).toEqual(once);
    expect(once.secrets).toEqual({ kept: "other" });
  });
  test("property: journal resolution and application are idempotent", () => {
    fc.assert(
      fc.property(
        fc.option(fc.integer({ min: 1, max: 50 }), { nil: undefined }),
        fc.integer({ min: 1, max: 50 }),
        fc.constantFrom("staged" as const, "rollback" as const),
        fc.array(fc.string({ minLength: 1, maxLength: 8 }), { maxLength: 5 }),
        fc.dictionary(fc.string({ minLength: 1, maxLength: 8 }), fc.string()),
        (current, target, kind, removeSecrets, secrets) => {
          const res = resolveJournal(current, target, kind);
          expect(resolveJournal(current, target, kind)).toEqual(res);
          const desired = { state: { gen: target }, cache: { gen: target }, removeSecrets };
          const once = applyJournal(desired, secrets);
          const twice = applyJournal(desired, once.secrets);
          expect(twice).toEqual(once);
          for (const key of removeSecrets) {
            expect(Object.hasOwn(once.secrets, key)).toBe(false);
          }
        },
      ),
    );
  });
});
