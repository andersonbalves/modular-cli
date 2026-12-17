import { describe, expect, test } from "vitest";
import { isSpanId, isTraceId, newSpanId, newTraceId } from "./ids.js";

const sequence = (values: string[]) => () => values.shift()!;

describe("REQ-PROP W3C ids", () => {
  test("accepts only non-zero lowercase hex of the right size", () => {
    expect(isTraceId("a".repeat(32))).toBe(true);
    expect(isSpanId("1".repeat(16))).toBe(true);
    for (const value of ["0".repeat(32), "A".repeat(32), "a".repeat(31)])
      expect(isTraceId(value)).toBe(false);
    expect(isSpanId("0".repeat(16))).toBe(false);
  });

  test("draws again until the id is valid", () => {
    expect(newTraceId(sequence(["0".repeat(32), "b".repeat(32)]))).toBe("b".repeat(32));
    expect(newSpanId(sequence(["0".repeat(16), "c".repeat(16)]))).toBe("c".repeat(16));
  });
});
