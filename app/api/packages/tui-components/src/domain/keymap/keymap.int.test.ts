import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { isReservedKey, RESERVED_KEYS } from "./reserved-keys.js";
import { chordOf, resolveBindings } from "./resolve-bindings.js";

describe("REQ-TUI-04 reserved keys", () => {
  test("ctrl+c, esc and ? are reserved", () => {
    expect(RESERVED_KEYS).toEqual({ "ctrl+c": "cancel", esc: "back", "?": "help" });
    expect(isReservedKey("ctrl+c")).toBe(true);
    expect(isReservedKey("toString")).toBe(false);
    expect(isReservedKey("q")).toBe(false);
  });

  test("a reserved registration is ignored and reported with addon id and key", () => {
    const { accepted, conflicts } = resolveBindings("skills", ["q", "ctrl+c", "esc", "?", "enter"]);
    expect(accepted).toEqual(["q", "enter"]);
    expect(conflicts).toEqual([
      { addonId: "skills", key: "ctrl+c", reservedFor: "cancel" },
      { addonId: "skills", key: "esc", reservedFor: "back" },
      { addonId: "skills", key: "?", reservedFor: "help" },
    ]);
  });

  test("property: accepted and conflicts partition the request", () => {
    fc.assert(
      fc.property(
        fc.array(fc.oneof(fc.string(), fc.constantFrom("ctrl+c", "esc", "?"))),
        (keys) => {
          const { accepted, conflicts } = resolveBindings("a", keys);
          expect(accepted.length + conflicts.length).toBe(keys.length);
          expect(accepted.some(isReservedKey)).toBe(false);
        },
      ),
    );
  });
});

describe("chordOf", () => {
  test("names, modifiers and characters", () => {
    expect(chordOf("c", { ctrl: true })).toBe("ctrl+c");
    expect(chordOf("", { escape: true })).toBe("esc");
    expect(chordOf("?", {})).toBe("?");
    expect(chordOf("Q", {})).toBe("q");
    expect(chordOf("", { tab: true, shift: true })).toBe("shift+tab");
    expect(chordOf("", { downArrow: true })).toBe("down");
    expect(chordOf("x", { meta: true })).toBe("meta+x");
    expect(chordOf("A", { shift: true })).toBe("a");
    expect(chordOf("", {})).toBeUndefined();
  });
});
