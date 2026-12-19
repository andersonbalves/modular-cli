import { describe, expect, test } from "vitest";
import { markdownLines } from "./markdown.js";

const text = (source: string, width = 40): string[] =>
  markdownLines(source, width).map((line) => line.map((part) => part.text).join(""));
const styles = (source: string): string[] =>
  markdownLines(source, 40).flatMap((line) => line.map((part) => part.style));

describe("REQ-TUI-13 markdownLines", () => {
  test("heading, paragraph and thematic break", () => {
    expect(text("# Título\n\ntexto\n\n---")).toEqual(["# Título", "", "texto", "", "─".repeat(40)]);
  });

  test("emphasis, strong and inline code keep their styles", () => {
    const parts = markdownLines("a *b* **c** `d`", 40)[0] ?? [];
    expect(
      parts.filter((part) => part.style !== "plain").map((part) => [part.text, part.style]),
    ).toEqual([
      ["b", "em"],
      ["c", "strong"],
      ["d", "code"],
    ]);
  });

  test("links show text plus URL", () => {
    expect(text("[doc](https://x.dev/a)")).toEqual(["doc (https://x.dev/a)"]);
    expect(text("<https://x.dev>")).toEqual(["https://x.dev"]);
  });

  test("ordered and unordered lists, nested", () => {
    expect(text("- a\n- b\n  - c\n\n1. um\n2. dois")).toEqual([
      "• a",
      "• b",
      "  • c",
      "",
      "1. um",
      "2. dois",
    ]);
  });

  test("block quote", () => {
    expect(text("> citação")).toEqual(["▎ citação"]);
  });

  test("fenced code block with language", () => {
    expect(text("```ts\nconst a = 1;\n```")).toEqual(["╭ ts", "│ const a = 1;"]);
  });

  test("table", () => {
    expect(text("| a | b |\n|---|---|\n| 1 | 2 |")).toEqual([
      "│ a │ b │",
      "├───┼───┤",
      "│ 1 │ 2 │",
    ]);
  });

  test("prose wraps at the width", () => {
    expect(text("um dois três quatro", 10)).toEqual(["um dois", "três", "quatro"]);
  });

  test("a streaming unclosed fence renders as code, unclosed emphasis as text", () => {
    expect(text("antes\n\n```js\nlet x")).toEqual(["antes", "", "╭ js", "│ let x"]);
    expect(() => markdownLines("texto **negrito aberto e `código", 20)).not.toThrow();
    expect(text("**aberto")).toEqual(["**aberto"]);
  });

  test("terminal control sequences are removed", () => {
    expect(text("a\u001b[31mb\u001b]0;título\u0007c")).toEqual(["abc"]);
  });

  test("without color the structure is still visible through symbols", () => {
    const joined = text("# H\n\n> q\n\n```\ncode\n```").join("\n");
    expect(joined).toContain("# H");
    expect(joined).toContain("▎ q");
    expect(joined).toContain("│ code");
  });

  test("long code lines are cut with an ellipsis", () => {
    const [line] = text("```\n" + "x".repeat(50) + "\n```", 12);
    expect([...(line ?? "")]).toHaveLength(12);
    expect(line?.endsWith("…")).toBe(true);
  });

  test("styles are semantic names only", () => {
    expect(new Set(styles("# a\n\n> b\n\n`c`"))).toEqual(
      new Set(["heading", "quote", "plain", "code"]),
    );
  });
});
