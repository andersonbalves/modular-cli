import fc from "fast-check";
import { describe, test } from "vitest";
import { greet, NAME_MAX_LENGTH } from "./greeting.js";

describe("greet", () => {
  test("REQ-HELLO-01 accepts every non-blank name up to the limit", () => {
    const names = fc
      .string({ minLength: 1, maxLength: NAME_MAX_LENGTH })
      .filter((value) => value.trim() !== "");
    fc.assert(fc.property(names, (raw) => greet(raw)._unsafeUnwrap().name === raw.trim()));
  });
});
