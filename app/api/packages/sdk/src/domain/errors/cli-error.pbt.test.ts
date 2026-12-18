import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { ERROR_CATEGORIES, EXIT_CODES } from "./categories.js";
import { cliError, isValidErrorCode } from "./cli-error.js";
import { exitCodeOf } from "./exit-codes.js";

const categoryArb = fc.constantFrom(...ERROR_CATEGORIES);
const errorArb = fc.tuple(categoryArb, fc.string()).map(([category, message]) =>
  category === "CANCELLED"
    ? cliError.cancelled(message)
    : cliError[
        (
          {
            INTERNAL: "internal",
            VALIDATION: "validation",
            AUTH: "auth",
            NOT_FOUND: "notFound",
            CONFLICT: "conflict",
            NETWORK: "network",
          } as const
        )[category]
      ]("SOME_CODE", message),
);

describe("REQ-ERR-02 exit codes", () => {
  test("exitCodeOf is total, equals the category code and is never 0", () => {
    fc.assert(
      fc.property(errorArb, (error) => {
        expect(exitCodeOf(error)).toBe(EXIT_CODES[error.category]);
        expect(exitCodeOf(error)).not.toBe(0);
      }),
    );
  });
});

describe("REQ-ERR-03 error code format", () => {
  test("property: accepted iff it matches the pattern", () => {
    fc.assert(
      fc.property(fc.string(), (text) => {
        expect(isValidErrorCode(text)).toBe(/^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/.test(text));
      }),
    );
    const upperSnake = fc
      .array(fc.stringMatching(/^[A-Z][A-Z0-9]{0,4}$/), { minLength: 1, maxLength: 4 })
      .map((parts) => parts.join("_"));
    fc.assert(fc.property(upperSnake, (code) => isValidErrorCode(code)));
  });
});
