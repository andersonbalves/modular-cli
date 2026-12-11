import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { initialListState, listReducer, type ListAction } from "./list.state.js";
import { initialMultiSelectState, multiSelectReducer } from "./multi-select.state.js";
import {
  initialTextInputState,
  textInputReducer,
  type TextInputAction,
} from "./text-input.state.js";

describe("list reducer", () => {
  test("moves, clamps and scrolls so the cursor stays visible", () => {
    let state = initialListState(20, 5);
    expect(state).toEqual({ count: 20, visible: 5, cursor: 0, start: 0 });
    state = listReducer(state, { type: "up" });
    expect(state.cursor).toBe(0);
    for (let index = 0; index < 5; index += 1) state = listReducer(state, { type: "down" });
    expect(state).toMatchObject({ cursor: 5, start: 1 });
    state = listReducer(state, { type: "end" });
    expect(state).toMatchObject({ cursor: 19, start: 15 });
    state = listReducer(state, { type: "down" });
    expect(state.cursor).toBe(19);
    state = listReducer(state, { type: "pageUp" });
    expect(state).toMatchObject({ cursor: 14, start: 14 });
    state = listReducer(state, { type: "pageDown" });
    expect(state.cursor).toBe(19);
    state = listReducer(state, { type: "home" });
    expect(state).toMatchObject({ cursor: 0, start: 0 });
  });

  test("resize keeps the state valid, including an empty list", () => {
    const state = listReducer(initialListState(20, 5), { type: "end" });
    expect(listReducer(state, { type: "resize", count: 3, visible: 5 })).toMatchObject({
      cursor: 2,
      start: 0,
    });
    expect(listReducer(state, { type: "resize", count: 0, visible: 5 })).toMatchObject({
      cursor: 0,
      count: 0,
    });
    expect(initialListState(0, 0)).toMatchObject({ visible: 1 });
  });

  test("property: the cursor is always inside the visible window", () => {
    const action: fc.Arbitrary<ListAction> = fc.oneof(
      fc.constantFrom<ListAction>(
        { type: "up" },
        { type: "down" },
        { type: "home" },
        { type: "end" },
        { type: "pageUp" },
        { type: "pageDown" },
      ),
      fc.record({
        type: fc.constant("resize" as const),
        count: fc.integer({ min: 0, max: 80 }),
        visible: fc.integer({ min: 1, max: 12 }),
      }),
    );
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 80 }),
        fc.integer({ min: 1, max: 12 }),
        fc.array(action, { maxLength: 60 }),
        (count, visible, actions) => {
          let state = initialListState(count, visible);
          for (const next of actions) {
            state = listReducer(state, next);
            if (state.count === 0) continue;
            expect(state.cursor).toBeGreaterThanOrEqual(state.start);
            expect(state.cursor).toBeLessThan(state.start + Math.min(state.visible, state.count));
            expect(state.cursor).toBeLessThan(state.count);
          }
        },
      ),
    );
  });
});

describe("multi-select reducer", () => {
  test("toggle checks and unchecks the item under the cursor", () => {
    let state = initialMultiSelectState(4, 4);
    state = multiSelectReducer(state, { type: "toggle" });
    state = multiSelectReducer(state, { type: "down" });
    state = multiSelectReducer(state, { type: "down" });
    state = multiSelectReducer(state, { type: "toggle" });
    expect(state.selected).toEqual([0, 2]);
    state = multiSelectReducer(state, { type: "toggle" });
    expect(state.selected).toEqual([0]);
  });

  test("toggleAll selects everything, then clears", () => {
    let state = initialMultiSelectState(3, 3, [1]);
    state = multiSelectReducer(state, { type: "toggleAll" });
    expect(state.selected).toEqual([0, 1, 2]);
    expect(multiSelectReducer(state, { type: "toggleAll" }).selected).toEqual([]);
  });

  test("initial selection is sanitized, resize drops stale indices, empty list ignores toggle", () => {
    expect(initialMultiSelectState(3, 3, [2, 2, 9, -1, 0]).selected).toEqual([0, 2]);
    const shrunk = multiSelectReducer(initialMultiSelectState(5, 3, [0, 4]), {
      type: "resize",
      count: 2,
      visible: 3,
    });
    expect(shrunk.selected).toEqual([0]);
    const empty = initialMultiSelectState(0, 3);
    expect(multiSelectReducer(empty, { type: "toggle" })).toBe(empty);
  });
});

describe("text input reducer", () => {
  test("typing, editing and moving", () => {
    let state = initialTextInputState("ac");
    state = textInputReducer(state, { type: "left" });
    state = textInputReducer(state, { type: "insert", text: "b" });
    expect(state).toEqual({ value: "abc", cursor: 2 });
    state = textInputReducer(state, { type: "backspace" });
    expect(state).toEqual({ value: "ac", cursor: 1 });
    state = textInputReducer(state, { type: "delete" });
    expect(state).toEqual({ value: "a", cursor: 1 });
    state = textInputReducer(state, { type: "home" });
    expect(textInputReducer(state, { type: "backspace" })).toEqual(state);
    state = textInputReducer(state, { type: "end" });
    expect(textInputReducer(state, { type: "delete" })).toEqual(state);
    expect(textInputReducer(state, { type: "right" })).toEqual(state);
    expect(textInputReducer(state, { type: "clear" })).toEqual({ value: "", cursor: 0 });
  });

  test("control characters never enter the field; astral characters count as one", () => {
    const state = initialTextInputState();
    expect(textInputReducer(state, { type: "insert", text: "\n\t\u0003" })).toBe(state);
    const emoji = textInputReducer(state, { type: "insert", text: "a😀b" });
    expect(emoji.cursor).toBe(3);
    expect(textInputReducer(emoji, { type: "left" }).cursor).toBe(2);
    expect(
      textInputReducer(textInputReducer(emoji, { type: "left" }), { type: "backspace" }).value,
    ).toBe("ab");
  });

  test("property: the cursor stays between 0 and the length", () => {
    const action: fc.Arbitrary<TextInputAction> = fc.oneof(
      fc.string().map((text) => ({ type: "insert" as const, text })),
      fc.constantFrom<TextInputAction>(
        { type: "backspace" },
        { type: "delete" },
        { type: "left" },
        { type: "right" },
        { type: "home" },
        { type: "end" },
        { type: "clear" },
      ),
    );
    fc.assert(
      fc.property(fc.array(action, { maxLength: 40 }), (actions) => {
        let state = initialTextInputState();
        for (const next of actions) {
          state = textInputReducer(state, next);
          expect(state.cursor).toBeGreaterThanOrEqual(0);
          expect(state.cursor).toBeLessThanOrEqual([...state.value].length);
        }
      }),
    );
  });
});
