import type { CommandNode } from "@modular-cli/engine";
import { ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { GroupSelector, type SelectorResult } from "./GroupSelector.js";

const command = (path: string[], summary: string) =>
  ({ source: {} as never, data: { path, summary, args: [], options: [] } }) as never;

const tree: CommandNode[] = [
  {
    segment: "skills",
    children: [
      { segment: "list", command: command(["skills", "list"], "Lista as skills"), children: [] },
      { segment: "show", command: command(["skills", "show"], "Mostra uma skill"), children: [] },
    ],
  },
  {
    segment: "config",
    children: [{ segment: "get", command: command(["config", "get"], "Lê"), children: [] }],
  },
];

const ENTER = "\r";
const ESC = "\u001B";
const CTRL_C = "\u0003";
const DOWN = "\u001B[B";

const tick = () => new Promise((resolve) => setTimeout(resolve, 30));

const mount = (initialPath: readonly string[] = []) => {
  const results: SelectorResult[] = [];
  const app = render(
    <ThemeProvider theme="dark" colorEnabled={false}>
      <GroupSelector tree={tree} initialPath={initialPath} onDone={(r) => results.push(r)} />
    </ThemeProvider>,
  );
  return { app, results };
};

describe("REQ-CMD-04 root shell and group selector", () => {
  test("the root lists the top-level groups", async () => {
    const { app } = mount();
    await tick();
    const frame = app.lastFrame() ?? "";
    expect(frame).toContain("modular-cli");
    expect(frame).toContain("skills ›");
    expect(frame).toContain("config ›");
    expect(frame).toContain("esc");
    app.unmount();
  });

  test("selecting a group opens its commands; selecting a command asks to run its path", async () => {
    const { app, results } = mount();
    await tick();
    app.stdin.write(ENTER);
    await tick();
    expect(app.lastFrame()).toContain("modular-cli › skills");
    expect(app.lastFrame()).toContain("Lista as skills");
    app.stdin.write(DOWN);
    await tick();
    app.stdin.write(ENTER);
    await tick();
    expect(results).toEqual([{ kind: "run", path: ["skills", "show"] }]);
    app.unmount();
  });

  test("esc goes back one level, and exits 0 at the root", async () => {
    const { app, results } = mount(["skills"]);
    await tick();
    expect(app.lastFrame()).toContain("Lista as skills");
    app.stdin.write(ESC);
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(app.lastFrame()).toContain("config ›");
    expect(results).toEqual([]);
    app.stdin.write(ESC);
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(results).toEqual([{ kind: "exit", exitCode: 0 }]);
    app.unmount();
  });

  test("ctrl+c finishes with 130", async () => {
    const { app, results } = mount();
    await tick();
    app.stdin.write(CTRL_C);
    await tick();
    expect(results).toEqual([{ kind: "exit", exitCode: 130 }]);
    app.unmount();
  });

  test("a group path that does not exist shows an empty state", async () => {
    const { app } = mount(["nope"]);
    await tick();
    expect(app.lastFrame()).toContain("Nada para mostrar aqui.");
    app.unmount();
  });
});
