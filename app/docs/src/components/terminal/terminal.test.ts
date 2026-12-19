import { codeToHtml } from "shiki";
import { describe, expect, it } from "vitest";

describe("REQ-DOC-05 terminal text", () => {
  it("preserves ANSI color and line breaks while escaping markup", async () => {
    const html = await codeToHtml("\u001b[31m<erro>\u001b[0m\nsegunda linha", {
      lang: "ansi",
      themes: { light: "catppuccin-latte", dark: "catppuccin-mocha" },
    });
    expect(html).toContain("&#x3C;erro>");
    expect(html).not.toContain("<erro>");
    expect(html).toContain("#d20f39");
    expect(html).toContain("#f38ba8");
    expect(html).toContain("\n");
    expect(html).toContain("segunda linha");
  });
});
