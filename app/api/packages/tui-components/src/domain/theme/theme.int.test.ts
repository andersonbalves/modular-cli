import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { PALETTES, THEME_NAMES } from "./palettes.js";
import { colorEnabledFor, isThemeName, resolveThemeName, resolveToken } from "./resolve-tokens.js";
import { THEME_TOKENS } from "./tokens.js";

describe("REQ-TUI-02 theme tokens", () => {
  test("dark and light are built in", () => {
    expect(THEME_NAMES).toEqual(["dark", "light"]);
  });

  test("every token is defined in every palette", () => {
    for (const name of THEME_NAMES) {
      expect(Object.keys(PALETTES[name]).toSorted()).toEqual([...THEME_TOKENS].toSorted());
    }
  });

  test("an unknown theme falls back to dark", () => {
    expect(resolveThemeName("solarized")).toBe("dark");
    expect(resolveToken("solarized", "accent", true)).toEqual(PALETTES.dark.accent);
    expect(resolveToken("light", "accent", true)).toEqual(PALETTES.light.accent);
    expect(isThemeName("light")).toBe(true);
    expect(isThemeName("toString")).toBe(false);
  });

  test("property: any token resolves to a color in any theme name", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...THEME_TOKENS),
        fc.oneof(fc.constantFrom(...THEME_NAMES), fc.string()),
        (token, theme) => {
          const style = resolveToken(theme, token, true);
          expect(typeof style.color).toBe("string");
          expect(style.color).not.toBe("");
        },
      ),
    );
  });
});

describe("REQ-TUI-03 monochrome", () => {
  test("with colors off every token resolves to an empty style", () => {
    fc.assert(
      fc.property(fc.constantFrom(...THEME_TOKENS), fc.string(), (token, theme) => {
        expect(resolveToken(theme, token, false)).toEqual({});
      }),
    );
  });

  test("NO_COLOR and color depth decide", () => {
    expect(colorEnabledFor(undefined, undefined)).toBe(true);
    expect(colorEnabledFor("", 24)).toBe(true);
    expect(colorEnabledFor("1", 24)).toBe(false);
    expect(colorEnabledFor(undefined, 1)).toBe(false);
    expect(colorEnabledFor(undefined, 4)).toBe(true);
  });
});
