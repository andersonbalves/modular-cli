import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { greet, NAME_MAX_LENGTH } from "./greeting.js";

describe("greet", () => {
  test("REQ-HELLO-01 greets a trimmed name", () => {
    expect(greet("  Ana ")._unsafeUnwrap()).toEqual({ name: "Ana", greeting: "Olá, Ana!" });
  });

  test("REQ-HELLO-02 rejects blank, non-text and oversized names", () => {
    for (const raw of ["", "   ", 42, ["Ana"], undefined, "a".repeat(NAME_MAX_LENGTH + 1)]) {
      expect(greet(raw)._unsafeUnwrapErr()).toMatchObject({
        category: "VALIDATION",
        code: "INVALID_NAME",
      });
    }
  });

  test("REQ-HELLO-01 accepts every non-blank name up to the limit", () => {
    const names = fc
      .string({ minLength: 1, maxLength: NAME_MAX_LENGTH })
      .filter((value) => value.trim() !== "");
    fc.assert(fc.property(names, (raw) => greet(raw)._unsafeUnwrap().name === raw.trim()));
  });
});
