import { TerminalProvider, ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import type { ReactElement } from "react";
import { describe, expect, test } from "vitest";
import { ProgressBarDemo, TaskListDemo, taskItemsAt } from "./progress.demos.js";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const mount = (element: ReactElement) =>
  render(
    <ThemeProvider theme="dark" colorEnabled={false}>
      <TerminalProvider columns={60}>{element}</TerminalProvider>
    </ThemeProvider>,
  );

describe("progress demos", () => {
  test("REQ-SHOW-06 ProgressBar shows a labelled bar and an indeterminate one", () => {
    const app = mount(<ProgressBarDemo />);
    const frame = app.lastFrame() ?? "";
    app.unmount();
    expect(frame).toContain("Baixando");
    expect(frame).toContain("Sem total");
  });

  test("REQ-SHOW-06 ProgressBar advances on its own", async () => {
    const app = mount(<ProgressBarDemo tickMs={10} />);
    const first = app.lastFrame();
    await wait(120);
    expect(app.lastFrame()).not.toBe(first);
    app.unmount();
  });

  test("REQ-SHOW-06 taskItemsAt walks the flow and keeps the other statuses", () => {
    expect(taskItemsAt(0).map(({ status }) => status)).toEqual([
      "running",
      "pending",
      "pending",
      "failed",
      "skipped",
    ]);
    expect(taskItemsAt(2).map(({ status }) => status)).toEqual([
      "done",
      "done",
      "running",
      "failed",
      "skipped",
    ]);
    expect(
      taskItemsAt(3)
        .map(({ status }) => status)
        .slice(0, 3),
    ).toEqual(["done", "done", "done"]);
  });

  test("REQ-SHOW-06 TaskList shows every task", () => {
    const app = mount(<TaskListDemo />);
    const frame = app.lastFrame() ?? "";
    app.unmount();
    for (const text of ["Instalar", "Compilar", "Testar", "estilo", "equipe"]) {
      expect(frame).toContain(text);
    }
  });
});
