import { TerminalProvider, ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import type { ReactElement } from "react";
import { describe, expect, test } from "vitest";
import { CollapsibleDemo, DiffViewDemo, MarkdownDemo, PromptInputDemo } from "./prompt.demos.js";

const wait = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));

const mount = (element: ReactElement) =>
  render(
    <ThemeProvider theme="dark" colorEnabled={false}>
      <TerminalProvider columns={60}>{element}</TerminalProvider>
    </ThemeProvider>,
  );

describe("prompt and text demos", () => {
  test("REQ-SHOW-03 PromptInput completes a mention and sends it when focused", async () => {
    const app = mount(<PromptInputDemo focused />);
    await wait();
    app.stdin.write("@RE");
    await wait();
    expect(app.lastFrame()).toContain("README.md");
    app.stdin.write("\t");
    await wait();
    app.stdin.write("\r");
    await wait();
    expect(app.lastFrame()).toContain("Enviado: @README.md");
    app.unmount();
  });

  test("REQ-SHOW-03 PromptInput ignores the keyboard when not focused", async () => {
    const app = mount(<PromptInputDemo focused={false} />);
    await wait();
    app.stdin.write("oi");
    await wait();
    expect(app.lastFrame()).toContain("Nada enviado");
    expect(app.lastFrame()).not.toContain("oi");
    app.unmount();
  });

  test("REQ-SHOW-03 Markdown shows the structure", () => {
    const frame = mount(<MarkdownDemo />).lastFrame();
    expect(frame).toContain("# Título");
    expect(frame).toContain("▎ uma citação");
    expect(frame).toContain("│ const resposta = 42;");
  });

  test("REQ-SHOW-03 DiffView shows the change", () => {
    const frame = mount(<DiffViewDemo />).lastFrame();
    expect(frame).toContain("- const b = 2;");
    expect(frame).toContain("+ const b = 20;");
  });

  test("REQ-SHOW-03 Collapsible toggles with enter when focused", async () => {
    const app = mount(<CollapsibleDemo focused />);
    await wait();
    expect(app.lastFrame()).toContain("▸ Pensando (+2 linhas)");
    app.stdin.write("\r");
    await wait();
    expect(app.lastFrame()).toContain("▾ Pensando");
    expect(app.lastFrame()).toContain("Li o arquivo.");
    app.unmount();
  });
});
