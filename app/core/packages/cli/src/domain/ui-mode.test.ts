import { describe, expect, test } from "vitest";
import { crossedMilestones, decideUiMode } from "./ui-mode.js";

describe("REQ-PRES-07 decideUiMode", () => {
  test.each([
    [{ stderrIsTty: true, ci: false, verbose: false }, "animated"],
    [{ stderrIsTty: true, ci: false, verbose: true }, "animated"],
    [{ stderrIsTty: true, ci: true, verbose: true }, "milestones"],
    [{ stderrIsTty: false, ci: false, verbose: true }, "milestones"],
    [{ stderrIsTty: true, ci: true, verbose: false }, "silent"],
    [{ stderrIsTty: false, ci: false, verbose: false }, "silent"],
  ] as const)("%j is %s", (facts, mode) => {
    expect(decideUiMode(facts)).toBe(mode);
  });
});

describe("REQ-PRES-07 crossedMilestones", () => {
  test("lists every 10% mark passed, in order", () => {
    expect(crossedMilestones(0, 35)).toEqual([10, 20, 30]);
    expect(crossedMilestones(35, 40)).toEqual([40]);
    expect(crossedMilestones(91, 100)).toEqual([100]);
  });

  test("nothing when no mark is crossed", () => {
    expect(crossedMilestones(11, 19)).toEqual([]);
    expect(crossedMilestones(50, 50)).toEqual([]);
    expect(crossedMilestones(0, 0)).toEqual([]);
  });
});
