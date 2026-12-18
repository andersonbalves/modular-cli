import { TerminalProvider, ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import type { ReactElement } from "react";
import { describe, expect, test } from "vitest";
import {
  BadgeDemo,
  DataTableDemo,
  SpinnerDemo,
  StatusAlertDemo,
  TextDemo,
  TreeViewDemo,
} from "./data-display.demos.js";

const frameOf = (element: ReactElement, columns = 60) => {
  const app = render(
    <ThemeProvider theme="dark" colorEnabled={false}>
      <TerminalProvider columns={columns}>{element}</TerminalProvider>
    </ThemeProvider>,
  );
  const frame = app.lastFrame() ?? "";
  app.unmount();
  return frame;
};

describe("data display demos", () => {
  test("REQ-SHOW-08 Text shows the four tones", () => {
    const frame = frameOf(<TextDemo />);
    for (const word of ["Primário", "Secundário", "Discreto", "Destaque"]) {
      expect(frame).toContain(word);
    }
  });

  test("REQ-SHOW-08 Badge shows every kind", () => {
    const frame = frameOf(<BadgeDemo />);
    for (const word of ["pronto", "falhou", "atenção", "novo", "neutro"]) {
      expect(frame).toContain(word);
    }
  });

  test("REQ-SHOW-05 StatusAlert keeps symbol and label without color", () => {
    const lines = frameOf(<StatusAlertDemo />).split("\n");
    expect(lines).toHaveLength(4);
    expect(lines.every((line) => line.trim().split(/\s+/).length >= 2)).toBe(true);
  });

  test("REQ-SHOW-08 Spinner shows its label", () => {
    expect(frameOf(<SpinnerDemo />)).toContain("Carregando");
  });

  test("REQ-SHOW-05 DataTable shows the rows and never exceeds the width", () => {
    const frame = frameOf(<DataTableDemo />, 40);
    expect(frame).toContain("Bruno");
    expect(Math.max(...frame.split("\n").map((line) => line.length))).toBeLessThanOrEqual(40);
  });

  test("REQ-SHOW-08 TreeView shows the nested labels", () => {
    const frame = frameOf(<TreeViewDemo />);
    expect(frame).toContain("tui-components");
    expect(frame).toContain("docs");
  });
});
