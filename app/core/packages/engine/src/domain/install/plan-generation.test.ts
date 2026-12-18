import { describe, expect, test } from "vitest";
import { planGeneration, planGenerationCollection } from "./plan-generation.js";

describe("REQ-INST-04 generation planning", () => {
  test("picks the number after the highest and cleans only staging", () => {
    expect(planGeneration(2, ["1", "4", "5.tmp", "01", "x"])).toEqual({
      next: 5,
      temporary: "5.tmp",
      cleanup: ["5.tmp"],
    });
    expect(planGeneration(undefined, []).next).toBe(1);
  });

  test("collects only committed generations nobody needs", () => {
    expect(planGenerationCollection(["1", "2", "3", "4", "5.tmp", "x"], 4, 3, [2])).toEqual(["1"]);
  });
});
