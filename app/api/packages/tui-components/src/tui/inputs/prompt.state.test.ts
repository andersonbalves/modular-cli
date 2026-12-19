import { describe, expect, test } from "vitest";
import {
  initialPromptState,
  promptReducer,
  submitPrompt,
  type PromptAction,
  type PromptState,
} from "./prompt.state.js";

const run = (actions: readonly PromptAction[], from: PromptState = initialPromptState()) =>
  actions.reduce(promptReducer, from);
const type = (text: string): PromptAction => ({ type: "insert", text });

describe("REQ-TUI-11 prompt state", () => {
  test("insert and delete", () => {
    const state = run([type("abc"), { type: "left" }, { type: "backspace" }, { type: "delete" }]);
    expect(state.value).toBe("a");
    expect(state.cursor).toBe(1);
  });

  test("newline and multi-line paste keep line breaks, CRLF becomes LF", () => {
    expect(run([type("a"), { type: "newline" }, type("b")]).value).toBe("a\nb");
    expect(run([type("a\r\nb\rc")]).value).toBe("a\nb\nc");
  });

  test("control characters are dropped", () => {
    expect(run([type("a\u001b[31mb\u0007")]).value).toBe("a[31mb");
  });

  test("home and end act on the current line", () => {
    const state = run([type("ab\ncd"), { type: "left" }, { type: "home" }]);
    expect(state.cursor).toBe(3);
    expect(promptReducer(state, { type: "end" }).cursor).toBe(5);
  });

  test("up and down move across lines keeping the column", () => {
    const base = run([type("abcd\nxy\nmnop")]);
    const up = promptReducer(base, { type: "up" });
    expect(up.cursor).toBe(7); // end of "xy" (column clamped)
    expect(promptReducer(up, { type: "down" }).cursor).toBe(10);
  });

  test("history: up twice shows the oldest, down twice returns to the draft", () => {
    let state = run([type("one")]);
    state = submitPrompt(state);
    state = submitPrompt(run([type("two")], state));
    expect(state.history).toEqual(["one", "two"]);
    state = run([{ type: "up" }, { type: "up" }], state);
    expect(state.value).toBe("one");
    state = run([{ type: "down" }, { type: "down" }], state);
    expect(state.value).toBe("");
    expect(state.browsing).toBeNull();
  });

  test("history restores a typed draft", () => {
    let state = submitPrompt(run([type("one")]));
    state = run([type("rascunho"), { type: "home" }, { type: "up" }], state);
    expect(state.value).toBe("one");
    expect(promptReducer(state, { type: "down" }).value).toBe("rascunho");
  });

  test("up with no history does nothing", () => {
    const state = run([type("a")]);
    expect(promptReducer(state, { type: "up" })).toBe(state);
  });

  test("blank submit changes nothing; real submit clears and records", () => {
    const blank = run([type("  "), { type: "newline" }]);
    expect(submitPrompt(blank)).toBe(blank);
    const done = submitPrompt(run([type("a"), { type: "newline" }, type("b")]));
    expect(done.value).toBe("");
    expect(done.history).toEqual(["a\nb"]);
  });

  test("replace swaps a range and clamps", () => {
    const state = run([type("@src/ma")]);
    const next = promptReducer(state, { type: "replace", from: 0, to: 99, text: "@src/main.ts " });
    expect(next.value).toBe("@src/main.ts ");
    expect(next.cursor).toBe(13);
  });
});
