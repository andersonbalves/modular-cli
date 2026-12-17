import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { validatePolicy } from "./validate-policy.js";

describe("REQ-POL-02 validatePolicy", () => {
  test("never throws on arbitrary input (property)", () => {
    fc.assert(
      fc.property(fc.anything(), (raw) => {
        const result = validatePolicy(raw);
        expect(result.isOk() || result.isErr()).toBe(true);
      }),
    );
  });
});
