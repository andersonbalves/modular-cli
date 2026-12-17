import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { columnWidths, padEnd, truncate } from "./column-widths.js";
import { viewportWindow } from "./viewport-window.js";

describe("REQ-TUI-05 column widths", () => {
  test("keeps the wanted widths when they fit", () => {
    expect(columnWidths([5, 10], 40)).toEqual([5, 10]);
    expect(columnWidths([], 40)).toEqual([]);
  });

  test("shrinks the widest columns first", () => {
    expect(columnWidths([4, 30, 30], 40)).toEqual([4, 16, 16]);
    const [a, b] = columnWidths([30, 30], 33);
    expect((a ?? 0) + (b ?? 0) + 2).toBe(33);
  });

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

  test("truncate and padEnd", () => {
    expect(truncate("abcdef", 4)).toBe("abc…");
    expect(truncate("abc", 4)).toBe("abc");
    expect(truncate("a\nb\tc", 10)).toBe("a b c");
    expect(truncate("abc", 0)).toBe("");
    expect(padEnd("ab", 4)).toBe("ab  ");
    expect(padEnd("abcdef", 4)).toBe("abcdef");
  });
});

describe("REQ-TUI-05 viewport window", () => {
  test("scrolls just enough to show the cursor", () => {
    expect(viewportWindow(100, 5, 0)).toEqual({ start: 0, end: 5 });
    expect(viewportWindow(100, 5, 5, 0)).toEqual({ start: 1, end: 6 });
    expect(viewportWindow(100, 5, 2, 10)).toEqual({ start: 2, end: 7 });
    expect(viewportWindow(3, 5, 2)).toEqual({ start: 0, end: 3 });
    expect(viewportWindow(0, 5, 0)).toEqual({ start: 0, end: 0 });
  });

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
