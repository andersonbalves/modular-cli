import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { THEME_NAMES } from "./palettes.js";
import { resolveToken } from "./resolve-tokens.js";
import { THEME_TOKENS } from "./tokens.js";

describe("REQ-TUI-02 theme tokens", () => {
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
});
