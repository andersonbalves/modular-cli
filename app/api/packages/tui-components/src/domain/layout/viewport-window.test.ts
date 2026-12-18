import { describe, expect, test } from "vitest";
import { viewportWindow } from "./viewport-window.js";

describe("REQ-TUI-05 viewport window", () => {
  test.each([
    [10, 3, 0, 0, { start: 0, end: 3 }],
    [10, 3, 5, 0, { start: 3, end: 6 }],
    [10, 3, 1, 5, { start: 1, end: 4 }],
    [10, 3, 4, 3, { start: 3, end: 6 }],
    [10, 3, 99, 0, { start: 7, end: 10 }],
    [2, 5, 1, 4, { start: 0, end: 2 }],
    [0, 3, 0, 0, { start: 0, end: 0 }],
  ])("total %i, visible %i, cursor %i, from %i", (total, visible, cursor, previous, window) => {
    expect(viewportWindow(total, visible, cursor, previous)).toEqual(window);
  });
});
