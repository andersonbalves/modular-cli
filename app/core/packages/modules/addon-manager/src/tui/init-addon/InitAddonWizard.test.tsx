import type { ModuleContext } from "@modular-cli/module-api";
import { okAsync } from "@modular-cli/sdk";
import { createTestContext } from "@modular-cli/sdk/testing";
import { ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { View as InitAddonWizard } from "./InitAddonWizard.js";

const tick = () => new Promise((r) => setTimeout(r, 30));

describe("REQ-SCAF-02 InitAddonWizard", () => {
  test("advances through wizard steps on Enter and writes scaffold on confirm", async () => {
    const context = createTestContext({ addonId: "addon-manager" });
    const writeProject = vi.fn(() => okAsync(undefined));
    const mod = {
      ...context,
      moduleId: "addon-manager",
      scaffold: { writeProject },
    } as unknown as ModuleContext;

    const onExit = vi.fn();
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <InitAddonWizard
          input={{
            args: { directory: "./my-new-addon" },
            options: { id: "my-new", package: "@acme/my-new", prefix: "mynew" },
          }}
          context={mod}
          onExit={onExit}
        />
      </ThemeProvider>,
    );
    await tick();
    expect(app.lastFrame()).toContain("Criar addon em ./my-new-addon");

    // Step through id -> package -> description -> prefix -> confirm -> create
    for (let i = 0; i < 5; i += 1) {
      app.stdin.write("\r");
      await tick();
    }
    expect(writeProject).toHaveBeenCalledOnce();
    expect(onExit).toHaveBeenCalledWith(0);
    app.unmount();
  });

  test("cancels on Escape with exit 130", async () => {
    const context = createTestContext({ addonId: "addon-manager" });
    const mod = {
      ...context,
      moduleId: "addon-manager",
      scaffold: { writeProject: vi.fn(() => okAsync(undefined)) },
    } as unknown as ModuleContext;

    const onExit = vi.fn();
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <InitAddonWizard input={{ args: {}, options: {} }} context={mod} onExit={onExit} />
      </ThemeProvider>,
    );
    await tick();
    app.stdin.write("\u001B");
    await tick();
    expect(onExit).toHaveBeenCalledWith(130);
    app.unmount();
  });

  test("edits active field via typing/backspace and navigates back with left arrow", async () => {
    const context = createTestContext({ addonId: "addon-manager" });
    const mod = {
      ...context,
      moduleId: "addon-manager",
      scaffold: { writeProject: vi.fn(() => okAsync(undefined)) },
    } as unknown as ModuleContext;

    const onExit = vi.fn();
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <InitAddonWizard
          input={{ args: { directory: "./dir" }, options: { id: "foo" } }}
          context={mod}
          onExit={onExit}
        />
      </ThemeProvider>,
    );
    await tick();
    app.stdin.write("x");
    await tick();
    expect(app.lastFrame()).toContain("ID: foox");

    app.stdin.write("\u007F");
    await tick();
    expect(app.lastFrame()).toContain("ID: foo");

    app.stdin.write("\r");
    await tick();
    expect(app.lastFrame()).toContain("Etapa atual: package");

    app.stdin.write("\u001B[D");
    await tick();
    expect(app.lastFrame()).toContain("Etapa atual: id");
    app.unmount();
  });
});
