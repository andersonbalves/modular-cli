import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { TerminalProvider } from "../providers/TerminalProvider.js";
import { ThemeProvider } from "../providers/ThemeProvider.js";
import { Markdown } from "./Markdown.js";

const frame = (source: string, colorEnabled = false, columns = 30): string =>
  render(
    <ThemeProvider colorEnabled={colorEnabled}>
      <TerminalProvider columns={columns}>
        <Markdown>{source}</Markdown>
      </TerminalProvider>
    </ThemeProvider>,
  ).lastFrame() ?? "";

describe("REQ-TUI-13 Markdown twin", () => {
  test("renders structure with symbols when colors are off", () => {
    const out = frame("# Olá\n\n> citação\n\n```\ncódigo\n```");
    expect(out).toContain("# Olá");
    expect(out).toContain("▎ citação");
    expect(out).toContain("│ código");
  });

  test("an unclosed fence does not throw", () => {
    expect(frame("```ts\nconst x")).toContain("│ const x");
  });

  test("lines fit the terminal width", () => {
    for (const line of frame("palavra ".repeat(20), false, 20).split("\n")) {
      expect([...line].length).toBeLessThanOrEqual(20);
    }
  });

  test("renders with colors on", () => {
    expect(frame("**forte**", true)).toContain("forte");
  });
});
