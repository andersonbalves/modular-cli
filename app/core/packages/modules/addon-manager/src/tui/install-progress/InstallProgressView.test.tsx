import type { ModuleContext, PreparedOperation } from "@modular-cli/module-api";
import { cliError, errAsync, okAsync } from "@modular-cli/sdk";
import { createTestContext } from "@modular-cli/sdk/testing";
import { ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { View as InstallProgressView } from "./InstallProgressView.js";
import { View as UpdateProgressView } from "./UpdateProgressView.js";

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
          effective: { auth: false, env: [] },
          ceiling: { auth: false, env: [] },
          existingGrant: [],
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
          effective: { auth: false, env: [] },
          ceiling: { auth: false, env: ["*"] },
          existingGrant: [],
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

describe("REQ-INST-07/09 UpdateProgressView", () => {
  test("exits 0 when no updates are available and confirms consent when community update requires it", async () => {
    const context = createTestContext({ addonId: "addon-manager" });
    const noopExit = vi.fn();
    const noopMod = {
      ...context,
      moduleId: "addon-manager",
      addons: { prepareUpdate: vi.fn(() => okAsync(null)) },
    } as unknown as ModuleContext;
    const noopApp = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <UpdateProgressView input={{ args: {}, options: {} }} context={noopMod} onExit={noopExit} />
      </ThemeProvider>,
    );
    await tick();
    expect(noopApp.lastFrame()).toContain("Nenhuma atualização disponível.");
    expect(noopExit).toHaveBeenCalledWith(0);
    noopApp.unmount();

    const prepared = {
      id: "upd-1",
      operation: "update" as const,
      previews: [
        {
          packageName: "@community/demo",
          version: "1.1.0",
          trustTier: "community" as const,
          origin: "registry" as const,
          declared: { auth: false, env: ["NEW_VAR"] },
          effective: { auth: false, env: [] },
          ceiling: { auth: false, env: ["*"] },
          existingGrant: [],
          requiresConsent: true,
        },
      ],
    };
    const commit = vi.fn(() =>
      okAsync([
        {
          packageName: "@community/demo",
          version: "1.1.0",
          origin: "registry" as const,
          trustTier: "community" as const,
          enabled: true,
          declared: { auth: false, env: ["NEW_VAR"] },
          effective: { auth: false, env: [] },
          cache: { status: "valid" as const },
        },
      ]),
    );
    const mod = {
      ...context,
      moduleId: "addon-manager",
      addons: { prepareUpdate: vi.fn(() => okAsync(prepared)), commit, abort: vi.fn() },
    } as unknown as ModuleContext;
    const onExit = vi.fn();
    const app = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <UpdateProgressView
          input={{ args: { package: "@community/demo" }, options: {} }}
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
    });
    expect(onExit).toHaveBeenCalledWith(0);
    app.unmount();

    // Auto-commit path when requiresConsent is false + error path + cancel path
    const officialPrepared = {
      id: "upd-2",
      operation: "update" as const,
      previews: [
        {
          packageName: "@acme/skills",
          version: "1.1.0",
          trustTier: "official" as const,
          origin: "registry" as const,
          declared: { auth: false, env: [] },
          effective: { auth: false, env: [] },
          ceiling: { auth: false, env: [] },
          existingGrant: [],
          requiresConsent: false,
        },
      ],
    };
    const officialCommit = vi.fn(() =>
      okAsync([
        {
          packageName: "@acme/skills",
          version: "1.1.0",
          origin: "registry" as const,
          trustTier: "official" as const,
          enabled: true,
          declared: { auth: false, env: [] },
          effective: { auth: false, env: [] },
          cache: { status: "valid" as const },
        },
      ]),
    );
    const officialExit = vi.fn();
    const officialApp = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <UpdateProgressView
          input={{ args: {}, options: { registry: "http://localhost:48873" } }}
          context={
            {
              ...context,
              moduleId: "addon-manager",
              addons: {
                prepareUpdate: vi.fn(() => okAsync(officialPrepared)),
                commit: officialCommit,
                abort: vi.fn(() => okAsync(undefined)),
              },
            } as unknown as ModuleContext
          }
          onExit={officialExit}
        />
      </ThemeProvider>,
    );
    await tick();
    expect(officialCommit).toHaveBeenCalledWith(officialPrepared);
    expect(officialExit).toHaveBeenCalledWith(0);
    officialApp.unmount();

    const cancelAbort = vi.fn(() => okAsync(undefined));
    const cancelExit = vi.fn();
    const cancelApp = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <UpdateProgressView
          input={{ args: { package: "@community/demo" }, options: {} }}
          context={
            {
              ...context,
              moduleId: "addon-manager",
              addons: {
                prepareUpdate: vi.fn(() => okAsync(prepared)),
                commit: vi.fn(),
                abort: cancelAbort,
              },
            } as unknown as ModuleContext
          }
          onExit={cancelExit}
        />
      </ThemeProvider>,
    );
    await tick();
    cancelApp.stdin.write("\u001B");
    await tick();
    expect(cancelAbort).toHaveBeenCalledWith(prepared);
    expect(cancelExit).toHaveBeenCalledWith(130);
    cancelApp.unmount();

    const errExit = vi.fn();
    const errApp = render(
      <ThemeProvider theme="dark" colorEnabled={false}>
        <UpdateProgressView
          input={{ args: {}, options: {} }}
          context={
            {
              ...context,
              moduleId: "addon-manager",
              addons: {
                prepareUpdate: vi.fn(() =>
                  errAsync(cliError.network("REGISTRY_UNAVAILABLE", "offline")),
                ),
              },
            } as unknown as ModuleContext
          }
          onExit={errExit}
        />
      </ThemeProvider>,
    );
    await tick();
    expect(errExit).toHaveBeenCalledWith(6);
    errApp.unmount();
  });
});
