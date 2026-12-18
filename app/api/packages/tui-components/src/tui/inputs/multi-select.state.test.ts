import { describe, expect, test } from "vitest";
import { initialMultiSelectState, multiSelectReducer } from "./multi-select.state.js";

describe("REQ-TUI-05 multi select state", () => {
  test("keeps only valid initial selections, sorted and unique", () => {
    expect(initialMultiSelectState(3, 3, [2, 0, 2, 9, -1]).selected).toEqual([0, 2]);
  });

  test("toggle checks and unchecks the cursor item", () => {
    const moved = multiSelectReducer(initialMultiSelectState(3, 3, [2]), { type: "down" });
    expect(moved.selected).toEqual([2]);
    const checked = multiSelectReducer(moved, { type: "toggle" });
    expect(checked.selected).toEqual([1, 2]);
    expect(multiSelectReducer(checked, { type: "toggle" }).selected).toEqual([2]);
    const empty = initialMultiSelectState(0, 3);
    expect(multiSelectReducer(empty, { type: "toggle" })).toBe(empty);
  });

  test("toggleAll selects everything, then nothing", () => {
    const all = multiSelectReducer(initialMultiSelectState(3, 3), { type: "toggleAll" });
    expect(all.selected).toEqual([0, 1, 2]);
    expect(multiSelectReducer(all, { type: "toggleAll" }).selected).toEqual([]);
  });

  test("resize drops selections past the new end", () => {
    const state = initialMultiSelectState(3, 3, [0, 2]);
    const resized = multiSelectReducer(state, { type: "resize", count: 2, visible: 3 });
    expect(resized.selected).toEqual([0]);
  });
});
