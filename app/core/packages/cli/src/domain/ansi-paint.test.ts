import { PALETTES, THEME_NAMES, THEME_TOKENS } from "@modular-cli/ui-core";
import { describe, expect, test } from "vitest";
import { createAnsiPaint } from "./ansi-paint.js";

const ESC = String.fromCharCode(27);

describe("REQ-PRES-04 ANSI paint", () => {
  test("a disabled paint returns the text untouched", () => {
    const paint = createAnsiPaint("dark", false);
    expect(paint({ text: "oi", token: "status.error", bold: true })).toBe("oi");
  });

  test("a segment without token or bold is plain even with color on", () => {
    expect(createAnsiPaint("dark", true)({ text: "oi" })).toBe("oi");
  });

  test("a token paints with its palette color and resets after", () => {
    const text = createAnsiPaint("dark", true)({ text: "x", token: "status.success" });
    expect(text).toBe(`${ESC}[92mx${ESC}[0m`);
  });

  test("bold and dim styles of the token are applied", () => {
    expect(createAnsiPaint("dark", true)({ text: "x", token: "status.error" })).toBe(
      `${ESC}[1;91mx${ESC}[0m`,
    );
    expect(createAnsiPaint("dark", true)({ text: "x", token: "text.muted" })).toBe(
      `${ESC}[2;90mx${ESC}[0m`,
    );
  });

  test("a bold segment without a token is just bold", () => {
    expect(createAnsiPaint("dark", true)({ text: "x", bold: true })).toBe(`${ESC}[1mx${ESC}[0m`);
  });

  test("an unknown theme falls back to dark", () => {
    expect(createAnsiPaint("neon", true)({ text: "x", token: "accent" })).toBe(
      createAnsiPaint("dark", true)({ text: "x", token: "accent" }),
    );
  });

  test("every color of every palette has an SGR code", () => {
    for (const theme of THEME_NAMES) {
      for (const token of THEME_TOKENS) {
        expect(PALETTES[theme][token].color).toBeTruthy();
        expect(createAnsiPaint(theme, true)({ text: "x", token })).toMatch(/\[[0-9;]+mx/);
      }
    }
  });
});
