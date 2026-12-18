import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { normalizeReturned } from "./normalize-outcome.js";

describe("REQ-EXEC-06 normalizeReturned", () => {
  test("never throws and never yields success from a non-conforming value (property)", () => {
    fc.assert(
      fc.property(fc.anything(), (value) => {
        const normalized = normalizeReturned(value, "x");
        if (normalized.result.isOk()) expect(normalized.result.value).toHaveProperty("data");
      }),
    );
  });
});
