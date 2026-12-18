import { describe, expect, test } from "vitest";
import { chordOf, resolveBindings } from "./resolve-bindings.js";

describe("REQ-TUI-04 bindings", () => {
  test("splits requested keys into accepted and conflicting", () => {
    expect(resolveBindings("a", ["x", "esc"])).toEqual({
      accepted: ["x"],
      conflicts: [{ addonId: "a", key: "esc", reservedFor: "back" }],
    });
  });

  test.each([
    ["c", { ctrl: true }, "ctrl+c"],
    ["X", { shift: true }, "x"],
    ["", { tab: true, shift: true }, "shift+tab"],
    ["", { return: true, meta: true }, "meta+enter"],
    ["", { escape: true }, "esc"],
  ])("input %o with %o is %s", (input, flags, chord) => {
    expect(chordOf(input, flags)).toBe(chord);
  });

  test("a press with no character and no named key has no chord", () => {
    expect(chordOf("", { ctrl: true })).toBeUndefined();
  });
});
