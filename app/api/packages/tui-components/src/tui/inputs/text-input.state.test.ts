import { describe, expect, test } from "vitest";
import {
  initialTextInputState,
  textInputReducer,
  type TextInputAction,
  type TextInputState,
} from "./text-input.state.js";

const apply = (state: TextInputState, ...actions: TextInputAction[]) =>
  actions.reduce(textInputReducer, state);

describe("REQ-TUI-05 text input state", () => {
  test("starts with the cursor after the last code point", () => {
    expect(initialTextInputState("a😀")).toEqual({ value: "a😀", cursor: 2 });
  });

  test("inserts at the cursor and drops control characters", () => {
    const state = apply(
      initialTextInputState("ac"),
      { type: "left" },
      { type: "insert", text: "b\n" },
    );
    expect(state).toEqual({ value: "abc", cursor: 2 });
    expect(apply(state, { type: "insert", text: "\u0007" })).toBe(state);
  });

  test("backspace and delete stop at the edges", () => {
    const start = apply(initialTextInputState("ab"), { type: "home" });
    expect(apply(start, { type: "backspace" })).toBe(start);
    expect(apply(start, { type: "delete" })).toEqual({ value: "b", cursor: 0 });
    const end = apply(start, { type: "end" });
    expect(apply(end, { type: "delete" })).toBe(end);
    expect(apply(end, { type: "backspace" })).toEqual({ value: "a", cursor: 1 });
  });

  test("moves within bounds and clears", () => {
    const state = initialTextInputState("a");
    expect(apply(state, { type: "right" }).cursor).toBe(1);
    expect(apply(state, { type: "left" }, { type: "left" }).cursor).toBe(0);
    expect(apply(state, { type: "clear" })).toEqual({ value: "", cursor: 0 });
  });
});
