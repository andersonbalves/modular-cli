import type { ModuleContext, PreparedOperation } from "@modular-cli/module-api";
import { okAsync } from "@modular-cli/sdk";
import { createTestContext } from "@modular-cli/sdk/testing";
import { ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { View as InstallProgressView } from "./InstallProgressView.js";

const tick = () => new Promise((r) => setTimeout(r, 40));

describe("REQ-INST-07/14 InstallProgressView", () => {
  test("cancelling before commit aborts prepared operation and exits 130", async () => {
    const { context } = createTestContext({ addonId: "addon-manager" });
    const prepared: PreparedOperation = {
      id: "prep-1",
      operation: "install",
      previews: [
        {
          packageName: "@community/demo",
          version: "1.0.0",
          trustTier: "community",
          origin: "registry",
          declared: { env: ["TOKEN"] },
          effective: { auth: false, env: [] },
          ceiling: { auth: false, env: ["*"] },
          existingGrant: [],
          requiresConsent: true,
        },
      ],
    };
    const abort = vi.fn(() => okAsync(undefined));
    const commit = vi.fn(() => okAsync([]));
    const mod = {
      ...context,
      moduleId: "addon-manager",
      addons: {
        prepareInstall: vi.fn(() => okAsync(prepared)),
        abort,
        commit,
      },
    } as unknown as ModuleContext;

    const onExit = vi.fn();
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <InstallProgressView
          input={{ args: { spec: "@community/demo" }, options: {} }}
          context={mod}
          onExit={onExit}
        />
      </ThemeProvider>,
    );
    await tick();
    expect(app.lastFrame()).toContain("Consentimento: @community/demo@1.0.0");

    // Cancel via Esc
    app.stdin.write("\u001B");
    await tick();
    expect(abort).toHaveBeenCalledWith(prepared);
    expect(commit).not.toHaveBeenCalled();
    expect(onExit).toHaveBeenCalledWith(130);
    app.unmount();
  });
});
