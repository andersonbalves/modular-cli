import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { progressLine } from "./progress-line.js";

const width = fc.integer({ min: 0, max: 200 });
const label = fc.string({ maxLength: 60 });
const total = fc.integer({ min: 1, max: 1000 });

const filled = (line: string): number => [...line].filter((char) => char === "█").length;
const percent = (line: string): number => Number(/(\d+)%$/.exec(line)?.[1] ?? Number.NaN);

describe("REQ-TUI-08 progressLine properties", () => {
  test("no line is wider than the width, determinate or not", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -50, max: 2000 }),
        fc.option(fc.integer({ min: -5, max: 1000 }), { nil: undefined }),
        label,
        width,
        fc.nat(500),
        (value, totalValue, text, w, frame) => {
          const state = {
            value,
            ...(totalValue === undefined ? {} : { total: totalValue }),
            label: text,
          };
          expect([...progressLine(state, w, frame)].length).toBeLessThanOrEqual(w);
        },
      ),
      { numRuns: 500 },
    );
  });

  test("monotonic in value: neither the filled cells nor the percentage decrease", () => {
    fc.assert(
      fc.property(
        total,
        fc.nat(1200),
        fc.nat(1200),
        fc.integer({ min: 20, max: 120 }),
        (t, a, b, w) => {
          const [low, high] = a <= b ? [a, b] : [b, a];
          const lowLine = progressLine({ value: low, total: t }, w);
          const highLine = progressLine({ value: high, total: t }, w);
          expect(filled(highLine)).toBeGreaterThanOrEqual(filled(lowLine));
          expect(percent(highLine)).toBeGreaterThanOrEqual(percent(lowLine));
        },
      ),
      { numRuns: 500 },
    );
  });

  test("0% is empty and 100% is full once the width leaves room for a bar", () => {
    fc.assert(
      fc.property(total, fc.integer({ min: 12, max: 120 }), (t, w) => {
        const empty = progressLine({ value: 0, total: t }, w);
        const full = progressLine({ value: t, total: t }, w);
        expect(filled(empty)).toBe(0);
        expect(percent(empty)).toBe(0);
        expect(percent(full)).toBe(100);
        expect(full).not.toContain("░");
      }),
    );
  });
});
