import type { ModuleContext, PreparedOperation } from "@modular-cli/module-api";
import { cliError, errAsync, okAsync } from "@modular-cli/sdk";
import { createTestContext } from "@modular-cli/sdk/testing";
import { ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { View as InstallProgressView } from "./InstallProgressView.js";

const tick = () => new Promise((r) => setTimeout(r, 40));

describe("REQ-INST-07/14 InstallProgressView", () => {
  test("cancelling before commit aborts prepared operation and exits 130", async () => {
    const context = createTestContext({ addonId: "addon-manager" });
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
          effective: { auth: false, env: [], spawn: [] },
          ceiling: { auth: false, env: ["*"], spawn: [] },
          existingGrant: [],
          existingSpawnGrant: [],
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

  test("auto-commits official addon without consent and exits 0", async () => {
    const context = createTestContext({ addonId: "addon-manager" });
    const prepared: PreparedOperation = {
      id: "prep-2",
      operation: "install",
      previews: [
        {
          packageName: "@modular-cli/addon-skills",
          version: "1.0.0",
          trustTier: "official",
          origin: "registry",
          declared: {},
          effective: { auth: false, env: [], spawn: [] },
          ceiling: { auth: false, env: [], spawn: [] },
          existingGrant: [],
          existingSpawnGrant: [],
          requiresConsent: false,
        },
      ],
    };
    const commit = vi.fn(() =>
      okAsync([
        {
          packageName: "@modular-cli/addon-skills",
          version: "1.0.0",
          origin: "registry" as const,
          trustTier: "official" as const,
          enabled: true,
          declared: {},
          effective: { auth: false, env: [] },
          cache: { status: "valid" as const },
        },
      ]),
    );
    const mod = {
      ...context,
      moduleId: "addon-manager",
      addons: { prepareInstall: vi.fn(() => okAsync(prepared)), commit, abort: vi.fn() },
    } as unknown as ModuleContext;

    const onExit = vi.fn();
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <InstallProgressView
          input={{ args: { spec: "@modular-cli/addon-skills" }, options: {} }}
          context={mod}
          onExit={onExit}
        />
      </ThemeProvider>,
    );
    await tick();
    expect(commit).toHaveBeenCalledWith(prepared);
    expect(onExit).toHaveBeenCalledWith(0);
    app.unmount();
  });

  test("confirms community consent on Enter and surfaces prepare failures", async () => {
    const context = createTestContext({ addonId: "addon-manager" });
    const prepared: PreparedOperation = {
      id: "prep-3",
      operation: "install",
      previews: [
        {
          packageName: "@community/demo",
          version: "1.0.0",
          trustTier: "community",
          origin: "registry",
          declared: { env: ["TOKEN"] },
          effective: { auth: false, env: [], spawn: [] },
          ceiling: { auth: false, env: ["*"], spawn: [] },
          existingGrant: [],
          existingSpawnGrant: [],
          requiresConsent: true,
        },
      ],
    };
    const commit = vi.fn(() => okAsync([]));
    const mod = {
      ...context,
      moduleId: "addon-manager",
      addons: { prepareInstall: vi.fn(() => okAsync(prepared)), commit, abort: vi.fn() },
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
    app.stdin.write("\r");
    await tick();
    expect(commit).toHaveBeenCalledWith(prepared, {
      interactive: true,
      accepted: true,
      grantEnv: [],
      grantSpawn: [],
    });
    expect(onExit).toHaveBeenCalledWith(0);
    app.unmount();

    const failExit = vi.fn();
    const failMod = {
      ...context,
      moduleId: "addon-manager",
      addons: {
        prepareInstall: vi.fn(() => errAsync(cliError.network("REGISTRY_UNAVAILABLE", "offline"))),
      },
    } as unknown as ModuleContext;
    const failApp = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <InstallProgressView
          input={{ args: { spec: "@community/demo" }, options: {} }}
          context={failMod}
          onExit={failExit}
        />
      </ThemeProvider>,
    );
    await tick();
    expect(failExit).toHaveBeenCalledWith(6);
    failApp.unmount();
  });
});
