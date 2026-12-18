import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { initialListState, listReducer, type ListAction } from "./list.state.js";
import {
  initialTextInputState,
  textInputReducer,
  type TextInputAction,
} from "./text-input.state.js";

describe("list reducer", () => {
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

describe("text input reducer", () => {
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
