import type {
  AddonAdminPort,
  InstalledAddonView,
  ModuleContext,
  ModuleHeadlessContext,
  PolicyView,
  PreparedOperation,
  ScaffoldPort,
  SettingsAdminPort,
} from "@modular-cli/module-api";
import { errAsync, ok, okAsync, type HeadlessOutput } from "@modular-cli/sdk";
import { createTestContext, renderBlocks, runCommand } from "@modular-cli/sdk/testing";
import { describe, expect, test, vi } from "vitest";
import {
  installHandler,
  updateHandler,
  uninstallHandler,
  rollbackHandler,
  listHandler,
  enableHandler,
  disableHandler,
  permissionsHandler,
  initAddonHandler,
} from "./addon-manager.handlers.js";

const sampleInstalled: readonly InstalledAddonView[] = [
  {
    packageName: "@modular-cli/addon-skills",
    version: "1.0.0",
    origin: "registry",
    source: "localhost:48873",
    trustTier: "official",
    enabled: true,
    declared: { env: [] },
    effective: { auth: false, env: [], spawn: [] },
    cache: { status: "valid" },
  },
  {
    packageName: "@community/broken",
    version: "0.2.0",
    origin: "registry",
    source: "registry.npmjs.org",
    trustTier: "community",
    enabled: true,
    declared: { env: ["TOKEN"] },
    effective: { auth: false, env: ["TOKEN"], spawn: [] },
    cache: { status: "invalid", errorCode: "INVALID_MANIFEST" },
  },
];

const makeFakeModuleContext = (overrides: Partial<AddonAdminPort> = {}) => {
  const context = createTestContext({ addonId: "addon-manager" });
  const prepared: PreparedOperation = {
    id: "prep-1",
    operation: "install",
    previews: [
      {
        packageName: "@modular-cli/addon-skills",
        version: "1.0.0",
        trustTier: "official",
        origin: "registry",
        resolvedHost: "localhost:48873",
        declared: { env: [] },
        effective: { auth: false, env: [], spawn: [] },
        ceiling: { auth: false, env: [], spawn: [] },
        existingGrant: [],
        existingSpawnGrant: [],
        requiresConsent: false,
      },
    ],
  };

  const addons: AddonAdminPort = {
    list: () => ok(sampleInstalled),
    prepareInstall: vi.fn(() => okAsync(prepared)),
    prepareUpdate: vi.fn(() => okAsync(null)),
    commit: vi.fn(() => okAsync([sampleInstalled[0]!])),
    abort: vi.fn(() => okAsync(undefined)),
    install: vi.fn(() => okAsync(sampleInstalled[0]!)),
    update: vi.fn(() => okAsync([])),
    uninstall: vi.fn(() => okAsync(undefined)),
    rollback: vi.fn(() => okAsync({ generation: 1 })),
    setEnabled: vi.fn(() => okAsync(undefined)),
    setGrants: vi.fn(() => okAsync(undefined)),
    ...overrides,
  };

  const policy: PolicyView = {
    modules: [
      { packageName: "@modular-cli/addon-manager", ceiling: { auth: false, env: [], spawn: [] } },
    ],
    catalog: [],
    trustedRegistries: ["localhost:48873"],
    allowAddonInstall: true,
    allowCommunityAddons: true,
    communityCeiling: { auth: false, env: ["TOKEN"], spawn: [] },
    telemetry: { auditAlwaysOn: true },
    evaluate: () => ({
      trustTier: "community",
      effective: { auth: false, env: [], spawn: [] },
      aboveCeiling: [],
    }),
  };

  const scaffold: ScaffoldPort = {
    writeProject: vi.fn(() => okAsync(undefined)),
  };

  const mod: ModuleHeadlessContext = {
    ...context,
    moduleId: "addon-manager",
    session: {} as ModuleContext["session"],
    installation: {} as ModuleContext["installation"],
    queries: {} as ModuleContext["queries"],
    addons,
    settings: {} as SettingsAdminPort,
    policy,
    scaffold,
  };
  return { mod, addons, scaffold };
};

const handlers = {
  "addon install": installHandler,
  "addon update": updateHandler,
  "addon uninstall": uninstallHandler,
  "addon rollback": rollbackHandler,
  "addon list": listHandler,
  "addon enable": enableHandler,
  "addon disable": disableHandler,
  "addon permissions": permissionsHandler,
  "init addon": initAddonHandler,
};
const cmd = (path: readonly string[]) => ({
  loadHeadless: async () => handlers[path.join(" ") as keyof typeof handlers],
});

const textOf = (output: HeadlessOutput): string =>
  renderBlocks(output.blocks ?? [], { width: 500 });

describe("addon-manager handlers (REQ-INST, REQ-ADM, REQ-SCAF)", () => {
  test("addon install prepares and commits with preview in data", async () => {
    const { mod, addons } = makeFakeModuleContext();
    const res = await runCommand(cmd(["addon", "install"]), mod, {
      args: { spec: "@modular-cli/addon-skills" },
      options: {},
    });
    const out = res._unsafeUnwrap();
    expect(textOf(out)).toContain("@modular-cli/addon-skills@1.0.0");
    expect(addons.prepareInstall).toHaveBeenCalledOnce();
    expect(addons.commit).toHaveBeenCalledOnce();
  });

  test("addon update reports PT-BR message when nothing to update", async () => {
    const { mod } = makeFakeModuleContext();
    const res = await runCommand(cmd(["addon", "update"]), mod, {
      args: {},
      options: {},
    });
    expect(textOf(res._unsafeUnwrap())).toContain("Nenhuma atualização");
  });

  test("addon uninstall, rollback, enable, disable and permissions delegate to module-api", async () => {
    const { mod, addons } = makeFakeModuleContext();

    expect(
      (
        await runCommand(cmd(["addon", "uninstall"]), mod, {
          args: { package: "@modular-cli/addon-skills" },
          options: {},
        })
      ).isOk(),
    ).toBe(true);
    expect(addons.uninstall).toHaveBeenCalledWith("@modular-cli/addon-skills");

    expect(
      (await runCommand(cmd(["addon", "rollback"]), mod, { args: {}, options: {} })).isOk(),
    ).toBe(true);
    expect(addons.rollback).toHaveBeenCalledOnce();

    expect(
      (
        await runCommand(cmd(["addon", "disable"]), mod, {
          args: { package: "@modular-cli/addon-skills" },
          options: {},
        })
      ).isOk(),
    ).toBe(true);
    expect(addons.setEnabled).toHaveBeenCalledWith("@modular-cli/addon-skills", false);

    expect(
      (
        await runCommand(cmd(["addon", "enable"]), mod, {
          args: { package: "@modular-cli/addon-skills" },
          options: {},
        })
      ).isOk(),
    ).toBe(true);
    expect(addons.setEnabled).toHaveBeenCalledWith("@modular-cli/addon-skills", true);

    const perms = await runCommand(cmd(["addon", "permissions"]), mod, {
      args: { package: "@community/broken" },
      options: { "revoke-env": "TOKEN" },
    });
    expect(perms.isOk()).toBe(true);
    expect(addons.setGrants).toHaveBeenCalledWith("@community/broken", { env: [], spawn: [] });
  });

  test("REQ-ADM-01 addon list outputs human table and JSON array including modules and invalid entries", async () => {
    const { mod } = makeFakeModuleContext();
    const out = (
      await runCommand(cmd(["addon", "list"]), mod, { args: {}, options: {} })
    )._unsafeUnwrap();
    expect(out.blocks?.some((block) => block.kind === "table")).toBe(true);
    expect(Array.isArray(out.data)).toBe(true);
    const rows = out.data as readonly Record<string, unknown>[];
    expect(rows.some((r) => r["packageName"] === "@modular-cli/addon-manager")).toBe(true);
    expect(rows.some((r) => r["packageName"] === "@modular-cli/addon-skills")).toBe(true);
    const invalid = rows.find((r) => r["packageName"] === "@community/broken");
    expect(invalid?.["status"]).toBe("invalid (INVALID_MANIFEST)");
  });

  test("init addon validates and delegates project write to scaffold port", async () => {
    const { mod, scaffold } = makeFakeModuleContext();
    const permsView = await runCommand(cmd(["addon", "permissions"]), mod, {
      args: { package: "@community/broken" },
      options: {},
    });
    expect(permsView.isOk()).toBe(true);

    const missingPkg = await runCommand(cmd(["addon", "uninstall"]), mod, {
      args: {},
      options: {},
    });
    expect(missingPkg._unsafeUnwrapErr().code).toBe("INVALID_USAGE");

    const okRes = await runCommand(cmd(["init", "addon"]), mod, {
      args: { directory: "./my-plugin" },
      options: { id: "my-plugin", package: "@acme/my-plugin", prefix: "myplug" },
    });
    expect(okRes.isOk()).toBe(true);
    expect(scaffold.writeProject).toHaveBeenCalledOnce();
  });
});

void errAsync;
