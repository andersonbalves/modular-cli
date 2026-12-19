import { createTestContext } from "@modular-cli/sdk/testing";
import { ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { COMPONENT_ENTRIES } from "../domain/catalog.js";
import { DemoScreen, View } from "./DemoView.js";

const wait = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));
const DOWN = "\u001B[B";
const ENTER = "\r";
const ESC = "\u001B";

const mount = (component: string) => {
  const onExit = vi.fn();
  const app = render(
    <ThemeProvider theme="dark" colorEnabled={false}>
      <DemoScreen component={component} onExit={onExit} tickMs={10} />
    </ThemeProvider>,
  );
  return { app, onExit };
};

const press = async (app: ReturnType<typeof render>, ...keys: string[]) => {
  for (const key of keys) {
    app.stdin.write(key);
    await wait();
  }
};

describe("DemoScreen", () => {
  test("REQ-SHOW-10 renders only the named demo", async () => {
    const { app } = mount("DataTable");
    await wait();
    const frame = app.lastFrame() ?? "";
    expect(frame).toContain("DataTable");
    expect(frame).toContain(COMPONENT_ENTRIES.find(({ id }) => id === "DataTable")?.summary);
    expect(frame).toContain("Bruno");
    expect(frame).not.toContain("Componentes");
    expect(frame).not.toContain("Escolhida");
    expect(frame).toMatch(/esc\s+sair/);
    app.unmount();
  });

  test("REQ-SHOW-10 SelectList is focused: ↓ and enter choose the second fruit", async () => {
    const { app, onExit } = mount("SelectList");
    await wait();
    await press(app, DOWN, ENTER);
    expect(app.lastFrame()).toContain("Escolhida: banana");
    expect(onExit).not.toHaveBeenCalled();
    app.unmount();
  });

  test("REQ-SHOW-10 esc exits with code 0", async () => {
    const { app, onExit } = mount("SelectList");
    await wait();
    await press(app, ESC);
    expect(onExit).toHaveBeenCalledWith(0);
    app.unmount();
  });

  test("REQ-SHOW-10 q exits a demo that does not type text", async () => {
    const { app, onExit } = mount("Spinner");
    await wait();
    await press(app, "q");
    expect(onExit).toHaveBeenCalledWith(0);
    app.unmount();
  });

  test("REQ-SHOW-10 q is typed into TextInput and the demo keeps running", async () => {
    const { app, onExit } = mount("TextInput");
    await wait();
    await press(app, "q");
    expect(app.lastFrame()).toContain("Você digitou 1 caracteres.");
    expect(onExit).not.toHaveBeenCalled();
    await press(app, ESC);
    expect(onExit).toHaveBeenCalledWith(0);
    app.unmount();
  });

  test("REQ-SHOW-10 the exported view reads the component argument", async () => {
    const onExit = vi.fn();
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <View
          input={{ args: { component: "TreeView" }, options: {} }}
          context={createTestContext({ addonId: "showcase" })}
          onExit={onExit}
        />
      </ThemeProvider>,
    );
    await wait();
    expect(app.lastFrame()).toContain("TreeView");
    app.unmount();
  });
});
