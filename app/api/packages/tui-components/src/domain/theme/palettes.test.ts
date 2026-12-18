import { describe, expect, test } from "vitest";
import { DEFAULT_THEME, PALETTES, THEME_NAMES } from "./palettes.js";
import { THEME_TOKENS } from "./tokens.js";

describe("REQ-TUI-02 palettes", () => {
  test("dark is the default of the two built-in themes", () => {
    expect(THEME_NAMES).toEqual(["dark", "light"]);
    expect(DEFAULT_THEME).toBe("dark");
  });

  test.each(THEME_NAMES)("%s colors every token", (name) => {
    for (const token of THEME_TOKENS) expect(PALETTES[name][token].color).toBeTruthy();
  });
});
