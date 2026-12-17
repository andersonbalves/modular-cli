import { describe, expect, test } from "vitest";
import { RESERVED_KEYS, isReservedKey } from "./reserved-keys.js";

describe("REQ-TUI-04 reserved keys", () => {
  test("the host reserves cancel, back and help", () => {
    expect(RESERVED_KEYS).toEqual({ "ctrl+c": "cancel", esc: "back", "?": "help" });
    for (const key of Object.keys(RESERVED_KEYS)) expect(isReservedKey(key)).toBe(true);
    expect(isReservedKey("q")).toBe(false);
    expect(isReservedKey("toString")).toBe(false);
  });
});
