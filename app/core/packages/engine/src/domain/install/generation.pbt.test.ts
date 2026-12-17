import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { applyJournal, resolveJournal } from "./journal.js";

describe("REQ-INST-04/11 generation planning and recovery", () => {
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
