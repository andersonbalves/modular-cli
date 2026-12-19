import { TerminalProvider, ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vitest";
import {
  DividerDemo,
  KeyHintBarDemo,
  PanelDemo,
  RowDemo,
  ScrollViewDemo,
  StackDemo,
} from "./layout.demos.js";

const frameOf = (element: ReactElement) => {
  const app = render(
    <ThemeProvider theme="dark" colorEnabled={false}>
      <TerminalProvider columns={50}>{element}</TerminalProvider>
    </ThemeProvider>,
  );
  const frame = app.lastFrame() ?? "";
  app.unmount();
  return frame;
};

describe("layout demos", () => {
  test("REQ-SHOW-08 Stack puts the items one under another", () => {
    const lines = frameOf(<StackDemo />).split("\n");
    expect(lines.findIndex((l) => l.includes("Primeiro"))).toBeLessThan(
      lines.findIndex((l) => l.includes("Segundo")),
    );
  });

  test("REQ-SHOW-08 Row puts the items on one line", () => {
    const line = frameOf(<RowDemo />)
      .split("\n")
      .find((l) => l.includes("Esquerda"));
    expect(line).toContain("Centro");
    expect(line).toContain("Direita");
  });

  test("REQ-SHOW-08 Panel shows its three titles", () => {
    const frame = frameOf(<PanelDemo />);
    for (const title of ["Borda neutra", "Sucesso", "Erro"]) expect(frame).toContain(title);
  });

  test("REQ-SHOW-08 Divider sits between two lines of text", () => {
    const lines = frameOf(<DividerDemo />).split("\n");
    expect(lines[0]).toContain("Acima");
    expect(lines.at(-1)).toContain("Abaixo");
    expect(lines.some((l) => l.includes("─"))).toBe(true);
  });

  test("REQ-SHOW-08 KeyHintBar lists the hints", () => {
    const frame = frameOf(<KeyHintBarDemo />);
    expect(frame).toContain("enter");
    expect(frame).toContain("voltar");
  });

  test("REQ-SHOW-08 ScrollView shows the end of the log and pgup scrolls when focused", async () => {
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <ScrollViewDemo focused />
      </ThemeProvider>,
    );
    await vi.waitFor(() => expect(app.lastFrame()?.split("\n")[0]).toBe("Linha 15 do registro"));
    await new Promise((resolve) => setTimeout(resolve, 60));
    app.stdin.write("\u001B[5~");
    await vi.waitFor(() => expect(app.lastFrame()?.split("\n")[0]).toBe("Linha 10 do registro"));
    app.unmount();
  });
});
