import { EXIT_CODES, exitCodeOf } from "@modular-cli/sdk";
import { describe, expect, test } from "vitest";
import { ERROR_DEMO_CATEGORIES, errorDemo } from "./error-demos.js";

const expected = [
  ["validation", "VALIDATION", "DEMO_VALIDATION"],
  ["not-found", "NOT_FOUND", "DEMO_NOT_FOUND"],
  ["conflict", "CONFLICT", "DEMO_CONFLICT"],
  ["network", "NETWORK", "DEMO_NETWORK"],
  ["auth", "AUTH", "DEMO_AUTH"],
  ["internal", "INTERNAL", "DEMO_INTERNAL"],
] as const;

describe("errorDemo", () => {
  test.each(expected)(
    "REQ-SHOW-07 %s maps to %s with a message and a hint",
    (id, category, code) => {
      const error = errorDemo(id)!;
      expect(error.category).toBe(category);
      expect(error.code).toBe(code);
      expect(error.message).not.toBe("");
      expect(error.hint).toBeTruthy();
      expect(exitCodeOf(error)).toBe(EXIT_CODES[category]);
    },
  );

  test("REQ-SHOW-07 lists every category and rejects an unknown one", () => {
    expect(ERROR_DEMO_CATEGORIES).toEqual(expected.map(([id]) => id));
    expect(errorDemo("nope")).toBeUndefined();
    expect(errorDemo(undefined)).toBeUndefined();
  });
});
