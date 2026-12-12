import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { planGeneration } from "./plan-generation.js";
import { resolveJournal } from "./journal.js";

describe("REQ-INST-04/11 generation planning and recovery", () => {
  test("allocates above all existing generations and keeps the previous active one", () => {
    expect(planGeneration(7, ["5", "6", "7", "8.tmp", "notes"])).toEqual({
      next: 8,
      temporary: "8.tmp",
      cleanup: ["5", "6", "8.tmp"],
    });
  });
  test("first generation begins at one", () => {
    expect(planGeneration(undefined, []).next).toBe(1);
  });
  test("completes only when the pointer reached the journal target", () => {
    expect(resolveJournal(8, 8)).toEqual({ action: "complete", generation: 8 });
    expect(resolveJournal(7, 8)).toEqual({ action: "discard", generation: 8 });
  });
  test("repeated recovery gives the same decision", () => {
    fc.assert(
      fc.property(fc.nat(), fc.nat(), (current, target) => {
        expect(resolveJournal(current, target)).toEqual(resolveJournal(current, target));
      }),
    );
  });
});
