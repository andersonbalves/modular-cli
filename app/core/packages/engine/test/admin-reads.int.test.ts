import { describe, expect, test } from "vitest";
import { buildModuleContext } from "../src/application/admin-reads/build-module-context.js";
import { createPolicyView } from "../src/application/admin-reads/policy-view.js";
import { boot } from "../src/application/boot/boot.flow.js";
import type { AddonContext } from "@modular-cli/sdk";
import { testPolicy } from "../src/domain/policy/policy-fixtures.js";
import {
  manifestSource,
  memoryAddonHome,
  memoryHome,
  memoryImporter,
  paths,
  pkg,
  policySource,
} from "./support/memory-adapters.js";

const baseContext = {
  addonId: "addon-manager",
  trustTier: "builtin",
  permissions: { auth: false, env: [], spawn: [] },
} as unknown as AddonContext;

const bootWith = async () => {
  const home = memoryHome({
    files: {
      [paths.configFile]: "cli:\n  theme: light\nskills:\n  limit: 3\n  token: from-yaml\n",
      [paths.secretsFile]: JSON.stringify({ addons: { skills: { token: "hunter2-secret" } } }),
    },
  });
  return (
    await boot(
      {
        policySource: policySource(testPolicy),
        home,
        addonHome: memoryAddonHome([pkg("@acme/skills"), pkg("@acme/old")]),
        importer: memoryImporter({
          "/g/@acme/skills": manifestSource("skills", {
            permissions: { env: ["A", "B"] },
            configFields: [
              { key: "limit", description: "n", type: "number" },
              { key: "token", description: "t", type: "string", secret: true },
            ],
          }),
          "/g/@acme/old": manifestSource("old", { apiVersion: 2 }),
        }),
        builtinManifests: {},
      },
      {
        cliVersion: "0.1.0",
        sdkVersion: "0.1.0",
        platform: "linux",
        devDirectories: [],
        rebuildCache: false,
      },
    )
  )._unsafeUnwrap();
};

describe("REQ-MOD-02 policy view", () => {
  const view = createPolicyView(testPolicy);

  test("exposes the catalog, registries, flags and ceilings read-only", () => {
    expect(view.modules[0]!.packageName).toBe("@modular-cli/addon-manager");
    expect(view.catalog.map((entry) => entry.packageName)).toEqual([
      "@modular-cli/addon-skills",
      "@acme/skills",
    ]);
    expect(view.catalog[0]).not.toHaveProperty("installScripts");
    expect(view.trustedRegistries).toContain("localhost:48873");
    expect(view.allowAddonInstall).toBe(true);
    expect(view.communityCeiling.auth).toBe(false);
  });

  test("preview before install: effective permissions and trust of a catalog package", () => {
    expect(
      view.evaluate({
        packageName: "@acme/skills",
        origin: "registry",
        resolvedHost: "registry.acme.test",
        declared: { env: ["A", "B"] },
      }),
    ).toEqual({
      trustTier: "official",
      effective: { auth: false, env: ["A"], spawn: [] },
      aboveCeiling: ["B"],
    });
  });

  test("a tarball install of the same package is a community addon needing a grant", () => {
    expect(
      view.evaluate({
        packageName: "@acme/skills",
        origin: "tarball",
        declared: { auth: true, env: ["A"] },
        grantedEnv: ["A"],
      }),
    ).toMatchObject({ trustTier: "community", effective: { auth: false, env: ["A"], spawn: [] } });
  });
});

describe("REQ-MOD-03..05 module context", () => {
  test("addons.list() includes invalid addons with their error code", async () => {
    const context = buildModuleContext(baseContext, "addon-manager", await bootWith());
    const list = context.addons.list()._unsafeUnwrap();
    expect(list.map((entry) => [entry.packageName, entry.cache])).toEqual([
      ["@acme/skills", { status: "valid" }],
      ["@acme/old", { status: "invalid", errorCode: "UNSUPPORTED_API_VERSION" }],
    ]);
    expect(list[0]).toMatchObject({
      version: "1.0.0",
      origin: "registry",
      enabled: true,
      trustTier: "official",
    });
    expect(list[0]!.declared).toEqual({ env: ["A", "B"] });
    expect(list[0]!.effective).toEqual({ auth: false, env: ["A"], spawn: [] });
  });

  test("settings: cli settings, config path, sections and masked secrets", async () => {
    const context = buildModuleContext(baseContext, "config-manager", await bootWith());
    expect(context.moduleId).toBe("config-manager");
    expect(context.settings.configPath).toBe(paths.configFile);
    expect(context.settings.cli()).toEqual({
      theme: "light",
      telemetryEnabled: true,
      showFarewell: true,
    });
    expect(context.settings.addonSections()["skills"]).toEqual({ limit: 3, token: "from-yaml" });
    const view = context.settings.addonView("skills")._unsafeUnwrap();
    expect(view.entries).toEqual([
      { key: "limit", secret: false, value: 3 },
      { key: "token", secret: true, value: "********" },
    ]);
    expect(JSON.stringify(view)).not.toContain("hunter2-secret");
  });

  test("a secret that is not stored is shown as undefined, and an unknown addon is NOT_FOUND", async () => {
    const booted = await bootWith();
    const context = buildModuleContext(baseContext, "config-manager", {
      ...booted,
      secrets: {},
    });
    expect(context.settings.addonView("skills")._unsafeUnwrap().entries[1]).toEqual({
      key: "token",
      secret: true,
      value: undefined,
    });
    expect(context.settings.addonView("missing")._unsafeUnwrapErr().category).toBe("NOT_FOUND");
  });

  test("an invalid addon has no fields but is still addressable by id only when its manifest loaded", async () => {
    const context = buildModuleContext(baseContext, "config-manager", await bootWith());
    expect(context.settings.addonView("old")._unsafeUnwrapErr().code).toBe("ADDON_NOT_FOUND");
  });

  test("write operations never return NOT_IMPLEMENTED", async () => {
    const context = buildModuleContext(baseContext, "addon-manager", await bootWith());
    const writes = [
      context.addons.install({ spec: "x" }),
      context.addons.update("x"),
      context.addons.uninstall("x"),
      context.addons.setEnabled("x", false),
      context.addons.setGrants("x", { env: [] }),
      context.settings.setCliSetting("theme", "light"),
      context.settings.setAddonSetting("skills", "limit", 4),
    ];
    for (const write of writes) {
      const result = await write;
      if (result.isErr()) {
        expect(result.error.code).not.toBe("NOT_IMPLEMENTED");
      }
    }
  });

  test("the base context members are kept", async () => {
    const context = buildModuleContext(baseContext, "addon-manager", await bootWith());
    expect(context.addonId).toBe("addon-manager");
    expect(context.permissions).toEqual({ auth: false, env: [], spawn: [] });
  });
});
