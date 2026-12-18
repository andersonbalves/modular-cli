import { describe, expect, test } from "vitest";
import { PALETTES } from "./palettes.js";
import { colorEnabledFor, isThemeName, resolveThemeName, resolveToken } from "./resolve-tokens.js";

describe("REQ-TUI-02/03 token resolution", () => {
  test("an unknown theme falls back to dark", () => {
    expect(isThemeName("toString")).toBe(false);
    expect(resolveThemeName("light")).toBe("light");
    expect(resolveThemeName("solarized")).toBe("dark");
    expect(resolveToken("light", "accent", true)).toEqual(PALETTES.light.accent);
  });

  test("colors off gives an empty style", () => {
    expect(resolveToken("dark", "accent", false)).toEqual({});
  });

  test.each([
    [undefined, undefined, true],
    ["", 24, true],
    ["1", 24, false],
    [undefined, 1, false],
  ])("NO_COLOR %o and depth %o give %o", (noColor, depth, enabled) => {
    expect(colorEnabledFor(noColor, depth)).toBe(enabled);
  });
});
