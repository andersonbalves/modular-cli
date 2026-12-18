import { TerminalProvider, ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import type { ReactElement } from "react";
import { describe, expect, test } from "vitest";
import { MultiSelectListDemo, SelectListDemo, TextInputDemo } from "./inputs.demos.js";

const wait = (ms = 40) => new Promise((resolve) => setTimeout(resolve, ms));
const DOWN = "\u001B[B";

const mount = (element: ReactElement) =>
  render(
    <ThemeProvider theme="dark" colorEnabled={false}>
      <TerminalProvider columns={60}>{element}</TerminalProvider>
    </ThemeProvider>,
  );

describe("input demos", () => {
  test("REQ-SHOW-06 SelectList moves with the arrows and confirms with enter when focused", async () => {
    const app = mount(<SelectListDemo focused />);
    await wait();
    expect(app.lastFrame()).toContain("Nada escolhido");
    app.stdin.write(DOWN);
    await wait();
    app.stdin.write("\r");
    await wait();
    expect(app.lastFrame()).toContain("Escolhida: banana");
    app.unmount();
  });

  test("REQ-SHOW-06 SelectList ignores the keyboard when not focused", async () => {
    const app = mount(<SelectListDemo focused={false} />);
    await wait();
    app.stdin.write(DOWN);
    app.stdin.write("\r");
    await wait();
    expect(app.lastFrame()).toContain("Nada escolhido");
    app.unmount();
  });

  test("REQ-SHOW-06 MultiSelectList toggles with space and submits with enter", async () => {
    const app = mount(<MultiSelectListDemo focused />);
    await wait();
    app.stdin.write(" ");
    await wait();
    app.stdin.write("\r");
    await wait();
    expect(app.lastFrame()).toContain("Confirmadas: maçã, banana");
    app.unmount();
  });

  test("REQ-SHOW-06 TextInput counts what is typed when focused", async () => {
    const app = mount(<TextInputDemo focused />);
    await wait();
    app.stdin.write("abc");
    await wait();
    expect(app.lastFrame()).toContain("3 caracteres");
    app.unmount();
  });

  test("REQ-SHOW-06 TextInput shows its placeholder when empty", () => {
    const app = mount(<TextInputDemo focused={false} />);
    const frame = app.lastFrame() ?? "";
    app.unmount();
    expect(frame).toContain("Digite algo");
  });
});
