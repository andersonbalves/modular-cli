import { describe, expect, test } from "vitest";
import { ERROR_CATEGORIES, EXIT_CODES } from "./categories.js";
import { exitCodeOf, exitCodeOfCategory } from "./exit-codes.js";

describe("REQ-ERR-02 exit codes", () => {
  test.each(ERROR_CATEGORIES)("%s maps to its own non-zero exit code", (category) => {
    expect(exitCodeOfCategory(category)).toBe(EXIT_CODES[category]);
    expect(exitCodeOf({ category })).toBe(EXIT_CODES[category]);
    expect(exitCodeOf({ category })).toBeGreaterThan(0);
  });
});
