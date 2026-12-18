import { describe, expect, test } from "vitest";
import { columnWidths, padEnd, truncate } from "./column-widths.js";

describe("REQ-TUI-05 column widths", () => {
  test("keeps the wanted widths when they fit", () => {
    expect(columnWidths([3, 4], 80)).toEqual([3, 4]);
    expect(columnWidths([], 80)).toEqual([]);
  });

  test("shrinks the widest columns first and hands out the remainder", () => {
    expect(columnWidths([2, 20, 20], 27)).toEqual([2, 11, 10]);
    expect(columnWidths([5, 5], 1)).toEqual([0, 0]);
  });

  test("truncates on one line with an ellipsis", () => {
    expect(truncate("a\n b", 10)).toBe("a b");
    expect(truncate("abcdef", 4)).toBe("abc…");
    expect(truncate("abc", 0)).toBe("");
  });

  test("pads by code points", () => {
    expect(padEnd("é", 3)).toBe("é  ");
    expect(padEnd("abcd", 2)).toBe("abcd");
  });
});
