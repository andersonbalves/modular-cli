import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { isSpanId, isTraceId, newSpanId, newTraceId } from "./ids.js";

describe("REQ-EXEC-04 W3C ids", () => {
  test("generated ids are always valid (property)", () => {
    const hex = (bytes: number): string =>
      fc.sample(fc.stringMatching(new RegExp(`^[0-9a-f]{${bytes * 2}}$`)), 1)[0]!;
    fc.assert(
      fc.property(fc.constant(null), () => {
        expect(isTraceId(newTraceId(hex))).toBe(true);
        expect(isSpanId(newSpanId(hex))).toBe(true);
      }),
      { numRuns: 20 },
    );
  });
});
