import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { hardWrap, wrapText } from "./wrap-text.js";

const width = fc.integer({ min: 1, max: 60 });
const count = (line: string): number => [...line].length;

describe("wrap properties", () => {
  test("no wrapped line is wider than the width", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 200 }), width, (text, w) => {
        for (const line of wrapText(text, w)) expect(count(line)).toBeLessThanOrEqual(w);
        for (const line of hardWrap(text, w)) expect(count(line)).toBeLessThanOrEqual(w);
      }),
      { numRuns: 400 },
    );
  });

  test("wrapping keeps every non-space character, in order", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 200 }), width, (text, w) => {
        const strip = (value: string): string => value.replace(/[\s]/gu, "");
        expect(strip(wrapText(text, w).join(""))).toBe(strip(text));
        expect(strip(hardWrap(text, w).join(""))).toBe(strip(text));
      }),
      { numRuns: 400 },
    );
  });
});
