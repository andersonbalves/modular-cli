import { describe, expect, test } from "vitest";
import { intOption } from "./numbers.js";

describe("intOption", () => {
  test.each([
    [5, 10, 1, 20, 5],
    [50, 10, 1, 20, 20],
    [-3, 10, 0, 20, 0],
    [2.9, 10, 1, 20, 2],
    ["x", 10, 1, 20, 10],
    [undefined, 10, 1, 20, 10],
    [Number.NaN, 10, 1, 20, 10],
  ])("%s with fallback %s in [%s, %s] is %s", (value, fallback, min, max, result) => {
    expect(intOption(value, fallback, min, max)).toBe(result);
  });
});
