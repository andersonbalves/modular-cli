import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { ERROR_CATEGORIES, EXIT_CODES, EXIT_SUCCESS, type CliErrorCategory } from "./categories.js";
import {
  cliError,
  isCliError,
  isValidErrorCode,
  type CliError,
  type ErrorCode,
} from "./cli-error.js";
import { exitCodeOf } from "./exit-codes.js";

describe("REQ-ERR-01 CliError is immutable data", () => {
  test("factories return a frozen record with _tag and defaults", () => {
    const error = cliError.validation("BAD_INPUT", "Entrada inválida.");
    expect(error).toEqual({
      _tag: "CliError",
      category: "VALIDATION",
      code: "BAD_INPUT",
      message: "Entrada inválida.",
      recoverable: true,
    });
    expect(Object.isFrozen(error)).toBe(true);
  });

  test("optional fields appear only when given; details are copied and frozen", () => {
    const details = { path: "a", count: 2, flag: true };
    const cause = new Error("x");
    const error = cliError.notFound("SKILL_NOT_FOUND", "Skill não encontrada.", {
      hint: "Use list.",
      details,
      cause,
    });
    expect(error.hint).toBe("Use list.");
    expect(error.cause).toBe(cause);
    expect(error.details).toEqual(details);
    expect(error.details).not.toBe(details);
    expect(Object.isFrozen(error.details)).toBe(true);
  });

  test("changing a created error has no effect", () => {
    const error = cliError.conflict("ALREADY_EXISTS", "Já existe.");
    expect(() => {
      (error as { code: string }).code = "OTHER";
    }).toThrow(TypeError);
    expect(error.code).toBe("ALREADY_EXISTS");
  });

  test("each factory maps to its category", () => {
    const made: Record<CliErrorCategory, CliError> = {
      INTERNAL: cliError.internal("X", "m"),
      VALIDATION: cliError.validation("X", "m"),
      AUTH: cliError.auth("X", "m"),
      NOT_FOUND: cliError.notFound("X", "m"),
      CONFLICT: cliError.conflict("X", "m"),
      NETWORK: cliError.network("X", "m"),
      CANCELLED: cliError.cancelled(),
    };
    for (const category of ERROR_CATEGORIES) expect(made[category].category).toBe(category);
  });

  test("cancelled() defaults to CANCELLED/OPERATION_CANCELLED in PT-BR", () => {
    const error = cliError.cancelled();
    expect(error.code).toBe("OPERATION_CANCELLED");
    expect(error.message).toBe("Operação cancelada pelo usuário.");
  });

  test("guard rejects non-errors", () => {
    for (const value of [null, undefined, 1, "x", {}, { _tag: "Other" }, { _tag: "CliError" }]) {
      expect(isCliError(value)).toBe(false);
    }
  });
});

describe("REQ-ERR-04 recoverability", () => {
  test("INTERNAL is never recoverable, even when asked", () => {
    expect(cliError.internal("X", "m", { recoverable: true }).recoverable).toBe(false);
  });

  test("other categories default to recoverable and honor the option", () => {
    expect(cliError.validation("X", "m").recoverable).toBe(true);
    expect(cliError.validation("X", "m", { recoverable: false }).recoverable).toBe(false);
  });
});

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
  test("table", () => {
    expect(EXIT_CODES).toEqual({
      INTERNAL: 1,
      VALIDATION: 2,
      AUTH: 3,
      NOT_FOUND: 4,
      CONFLICT: 5,
      NETWORK: 6,
      CANCELLED: 130,
    });
    expect(EXIT_SUCCESS).toBe(0);
  });

  test("exitCodeOf is total, equals the category code and is never 0", () => {
    fc.assert(
      fc.property(errorArb, (error) => {
        expect(exitCodeOf(error)).toBe(EXIT_CODES[error.category]);
        expect(exitCodeOf(error)).not.toBe(0);
      }),
    );
  });

  test("cancellation is 130", () => {
    expect(exitCodeOf(cliError.cancelled())).toBe(130);
  });
});

describe("REQ-ERR-03 error code format", () => {
  test("a lowercase code is rejected by the type", () => {
    // @ts-expect-error 'not-found' is not an UPPER_SNAKE_CASE literal
    const bad: ErrorCode = "not-found";
    expect(isValidErrorCode(bad)).toBe(false);
  });

  test("examples", () => {
    for (const ok of ["A", "SKILL_NOT_FOUND", "HTTP2_FAILED", "A1_B2"]) {
      expect(isValidErrorCode(ok)).toBe(true);
    }
    for (const bad of ["", "a", "_A", "A_", "A__B", "1A", "A-B", "A B", "a_b"]) {
      expect(isValidErrorCode(bad)).toBe(false);
    }
    expect(isValidErrorCode(42)).toBe(false);
  });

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
