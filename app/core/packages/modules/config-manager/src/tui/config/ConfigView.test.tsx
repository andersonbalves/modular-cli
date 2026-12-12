import type { ModuleContext } from "@modular-cli/module-api";
import { createTestContext } from "@modular-cli/sdk/testing";
import { ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { View as ConfigView } from "./ConfigView.js";

const tick = () => new Promise((r) => setTimeout(r, 30));

describe("REQ-CFG-01 ConfigView", () => {
  test("renders config path and settings with their sources and exits on q", async () => {
    const { context } = createTestContext({ addonId: "config-manager" });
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
