import type { ModuleContext } from "@modular-cli/module-api";
import { cliError, errAsync, okAsync } from "@modular-cli/sdk";
import { createTestContext } from "@modular-cli/sdk/testing";
import { ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { View as ConfigResetView } from "./ConfigResetView.js";
import { View as ConfigView } from "./ConfigView.js";

const tick = () => new Promise((r) => setTimeout(r, 30));

describe("REQ-CFG-01 ConfigView", () => {
  test("renders config path and settings with their sources and exits on q", async () => {
    const context = createTestContext({ addonId: "config-manager" });
    const mod = {
      ...context,
      moduleId: "config-manager",
      settings: {
        configPath: "/home/dev/.modular-cli/config.yaml",
        cliWithSources: () => [
          { key: "cli.theme", value: "dark", source: "default" as const },
          { key: "cli.telemetry.enabled", value: false, source: "file" as const },
        ],
      },
    } as unknown as ModuleContext;

    const onExit = vi.fn();
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <ConfigView input={{ args: {}, options: {} }} context={mod} onExit={onExit} />
      </ThemeProvider>,
    );
    await tick();

    const frame = app.lastFrame() ?? "";
    expect(frame).toContain("/home/dev/.modular-cli/config.yaml");
    expect(frame).toContain("cli.theme = dark (default)");
    expect(frame).toContain("cli.telemetry.enabled = false (file)");

    app.stdin.write("q");
    await tick();
    expect(onExit).toHaveBeenCalledWith(0);
    app.unmount();
  });
});

describe("REQ-CFG-05 ConfigResetView", () => {
  test("confirms reset on Enter and cancels on n", async () => {
    const context = createTestContext({ addonId: "config-manager" });
    const resetCliSettings = vi.fn(() => okAsync({ backupPath: "/tmp/config.yaml.bak" }));
    const mod = {
      ...context,
      moduleId: "config-manager",
      settings: {
        configPath: "/home/dev/.modular-cli/config.yaml",
        resetCliSettings,
      },
    } as unknown as ModuleContext;

    const onExitConfirm = vi.fn();
    const appConfirm = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <ConfigResetView input={{ args: {}, options: {} }} context={mod} onExit={onExitConfirm} />
      </ThemeProvider>,
    );
    await tick();
    expect(appConfirm.lastFrame()).toContain("Redefinir configuração");
    appConfirm.stdin.write("\r");
    await tick();
    expect(resetCliSettings).toHaveBeenCalledWith({ confirmed: true });
    expect(onExitConfirm).toHaveBeenCalledWith(0);
    appConfirm.unmount();

    const onExitCancel = vi.fn();
    const appCancel = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <ConfigResetView input={{ args: {}, options: {} }} context={mod} onExit={onExitCancel} />
      </ThemeProvider>,
    );
    await tick();
    appCancel.stdin.write("n");
    await tick();
    expect(onExitCancel).toHaveBeenCalledWith(130);
    appCancel.unmount();

    const onExitErr = vi.fn();
    const errApp = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <ConfigResetView
          input={{ args: {}, options: {} }}
          context={
            {
              ...context,
              moduleId: "config-manager",
              settings: {
                configPath: "/home/dev/.modular-cli/config.yaml",
                resetCliSettings: vi.fn(() =>
                  errAsync(cliError.conflict("OPERATION_IN_PROGRESS", "em andamento")),
                ),
              },
            } as unknown as ModuleContext
          }
          onExit={onExitErr}
        />
      </ThemeProvider>,
    );
    await tick();
    errApp.stdin.write("y");
    await tick();
    expect(onExitErr).toHaveBeenCalledWith(5);
    errApp.unmount();
  });
});
