import type { ModuleContext } from "@modular-cli/module-api";
import { cliError, errAsync, okAsync } from "@modular-cli/sdk";
import { createTestContext } from "@modular-cli/sdk/testing";
import { ThemeProvider } from "@modular-cli/tui-components";
import { render } from "ink-testing-library";
import { describe, expect, test, vi } from "vitest";
import { View as UpdateProgressView } from "./UpdateProgressView.js";

const tick = () => new Promise((r) => setTimeout(r, 40));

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
    // Ink may not be listening yet under load, so the key is sent until the view reacts to it.
    await vi.waitFor(() => {
      if (commit.mock.calls.length === 0) app.stdin.write("\r");
      expect(commit).toHaveBeenCalledWith(prepared, {
        interactive: true,
        accepted: true,
        grantEnv: [],
        grantSpawn: [],
      });
    });
    await tick();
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
