import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { columnWidths } from "./column-widths.js";
import { viewportWindow } from "./viewport-window.js";

describe("REQ-TUI-05 column widths", () => {
  test("property: never exceeds the width and never grows a column", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 10_000 }), { maxLength: 12 }),
        fc.integer({ min: 0, max: 400 }),
        fc.integer({ min: 0, max: 4 }),
        (wanted, total, gap) => {
          const widths = columnWidths(wanted, total, gap);
          expect(widths).toHaveLength(wanted.length);
          const used =
            widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, wanted.length - 1);
          if (wanted.length > 0 && total >= gap * (wanted.length - 1))
            expect(used).toBeLessThanOrEqual(total);
          widths.forEach((width, index) => {
            expect(width).toBeGreaterThanOrEqual(0);
            expect(width).toBeLessThanOrEqual(wanted[index] ?? 0);
          });
        },
      ),
    );
  });
});

describe("REQ-TUI-05 viewport window", () => {
  test("property: the cursor is always visible and the window stays in range", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 500 }),
        fc.integer({ min: 1, max: 40 }),
        fc.integer({ min: -5, max: 600 }),
        fc.integer({ min: -5, max: 600 }),
        (total, visible, cursor, previous) => {
          const { start, end } = viewportWindow(total, visible, cursor, previous);
          const at = Math.min(Math.max(cursor, 0), total - 1);
          expect(start).toBeLessThanOrEqual(at);
          expect(at).toBeLessThan(end);
          expect(start).toBeGreaterThanOrEqual(0);
          expect(end).toBeLessThanOrEqual(total);
          expect(end - start).toBe(Math.min(visible, total));
        },
      ),
    );
  });
});
