import { TerminalProvider, ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { ThoughtLine, ToolCallCard } from "./ToolCallCard.js";

const wrap = (node: React.ReactNode) => (
  <ThemeProvider colorEnabled={false}>
    <TerminalProvider columns={60}>{node}</TerminalProvider>
  </ThemeProvider>
);

const entry = {
  kind: "toolCall" as const,
  id: "t",
  title: "Rodar \u001b[2Jtestes",
  status: "failed" as const,
  toolKind: "execute",
  content: [
    { kind: "text" as const, text: Array.from({ length: 12 }, (_, i) => `l${i}`).join("\n") },
  ],
  rawInput: undefined,
  locations: ["src/a.ts"],
};

describe("REQ-AGENT-05 ToolCallCard", () => {
  test("shows kind, sanitized title, failed symbol, location and cut text", () => {
    const { lastFrame } = render(wrap(<ToolCallCard entry={entry} />));
    const frame = lastFrame() ?? "";
    expect(frame).toContain("✗ execute Rodar testes");
    expect(frame).not.toContain("\u001b[2J");
    expect(frame).toContain("src/a.ts");
    expect(frame).toContain("l7");
    expect(frame).not.toContain("l8");
    expect(frame).toContain("+4 linhas");
  });

  test("a location already named by a diff adds no line of its own", () => {
    const withDiff = {
      ...entry,
      status: "completed" as const,
      content: [{ kind: "diff" as const, path: "src/a.ts", oldText: "a\n", newText: "b\n" }],
    };
    const plain = render(wrap(<ToolCallCard entry={{ ...withDiff, locations: [] }} />)).lastFrame();
    const located = render(wrap(<ToolCallCard entry={withDiff} />)).lastFrame();
    expect(located).toBe(plain);
  });

  test("a thought shows as a collapsed line with its size", () => {
    const { lastFrame } = render(wrap(<ThoughtLine text={"a\nb\nc"} />));
    expect(lastFrame()).toContain("▸ pensamento (+3 linhas)");
  });
});
