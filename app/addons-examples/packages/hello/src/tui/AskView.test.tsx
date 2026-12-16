import type { CommandInput } from "@modular-cli/sdk";
import { createTestContext } from "@modular-cli/sdk/testing";
import { KeymapProvider, ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { View } from "./AskView.js";

const tick = () => new Promise((r) => setTimeout(r, 30));

const open = async (args: CommandInput["args"] = {}) => {
  const onExit = vi.fn();
  const app = render(
    <ThemeProvider theme="dark" colorEnabled={false}>
      <KeymapProvider addonId="hello">
        <View
          input={{ args, options: {} }}
          context={createTestContext({ addonId: "hello" })}
          onExit={onExit}
        />
      </KeymapProvider>
    </ThemeProvider>,
  );
  await tick();
  const type = async (text: string) => {
    app.stdin.write(text);
    await tick();
  };
  return { app, onExit, type };
};

describe("AskView", () => {
  test("REQ-HELLO-06 greets the typed name, q typed in the field does not exit", async () => {
    const { app, onExit, type } = await open();
    await type("q");
    expect(onExit).not.toHaveBeenCalled();
    await type("\r");
    expect(app.lastFrame()).toContain("Olá, q!");
    await type("q");
    expect(onExit).toHaveBeenCalledWith(0);
    app.unmount();
  });

  test("REQ-HELLO-07 shows the failure and esc exits with its code", async () => {
    const { app, onExit, type } = await open();
    await type("\r");
    expect(app.lastFrame()).toContain("Informe um nome");
    await type("\u001B");
    expect(onExit).toHaveBeenCalledWith(2);
    app.unmount();
  });

  test("REQ-HELLO-06 greets a name given as argument", async () => {
    const { app } = await open({ name: "Ana" });
    expect(app.lastFrame()).toContain("Olá, Ana!");
    app.unmount();
  });
});
