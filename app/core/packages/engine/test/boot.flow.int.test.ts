import { describe, expect, test } from "vitest";
import { boot, type BootDeps, type BootInput } from "../src/application/boot/boot.flow.js";
import type { ManifestData } from "../src/domain/discovery/cache-entry.js";
import { findNode } from "../src/domain/discovery/command-tree.js";
import { testPolicy } from "../src/domain/policy/policy-fixtures.js";
import {
  failingPolicySource,
  manifestSource,
  memoryAddonHome,
  memoryHome,
  memoryImporter,
  paths,
  pkg,
  policySource,
  type MemoryHomeOptions,
} from "./support/memory-adapters.js";

const builtin = (id: string): ManifestData => ({
  id,
  apiVersion: 1,
  description: id,
  commands: [{ path: [id, "now"], summary: "x", args: [], options: [] }],
  permissions: {},
  configFields: [],
});

const input = (over: Partial<BootInput> = {}): BootInput => ({
  cliVersion: "0.1.0",
  sdkVersion: "0.1.0",
  platform: "linux",
  devDirectories: [],
  rebuildCache: false,
  ...over,
});

const setup = (
  over: {
    home?: MemoryHomeOptions;
    packages?: ReturnType<typeof pkg>[];
    modules?: Record<string, unknown>;
    policy?: unknown;
    addonHomeFails?: boolean;
  } = {},
) => {
  const home = memoryHome(over.home);
  const importer = memoryImporter(over.modules ?? {});
  const deps: BootDeps = {
    policySource: policySource(over.policy ?? testPolicy),
    home,
    addonHome: memoryAddonHome(over.packages ?? [], [], over.addonHomeFails),
    importer,
    builtinManifests: { "@modular-cli/addon-manager": builtin("addon-manager") },
  };
  return { deps, home, importer };
};

const codes = (result: Awaited<ReturnType<typeof boot>>): string[] =>
  result._unsafeUnwrap().warnings.map((w) => w.code);

describe("boot flow (stage 1)", () => {
  test("an empty home boots with modules, default settings and no warnings", async () => {
    const { deps, importer } = setup();
    const result = (await boot(deps, input()))._unsafeUnwrap();
    expect(result.warnings).toEqual([]);
    expect(result.settings).toEqual({ theme: "dark", telemetryEnabled: true, showFarewell: true });
    expect(result.sources.map((s) => s.packageName)).toEqual(["@modular-cli/addon-manager"]);
    expect(findNode(result.tree, ["addon-manager", "now"])).toBeDefined();
    expect(importer.imported).toEqual([]);
  });

  test("installed addons are imported once, cached and registered", async () => {
    const { deps, home, importer } = setup({
      packages: [pkg("@acme/skills")],
      modules: { "/g/@acme/skills": manifestSource("skills") },
    });
    const first = (await boot(deps, input()))._unsafeUnwrap();
    expect(first.sources.map((s) => s.packageName)).toContain("@acme/skills");
    expect(importer.imported).toEqual(["/g/@acme/skills"]);
    expect(JSON.parse(home.files[paths.manifestCache]!).entries["@acme/skills"].status).toBe(
      "valid",
    );
    importer.imported.length = 0;
    await boot(deps, input());
    expect(importer.imported).toEqual([]);
  });

  test("REQ-HOME-01: a home that cannot be used fails with CLI_HOME_UNAVAILABLE", async () => {
    const error = (
      await boot(setup({ home: { ensureFails: true } }).deps, input())
    )._unsafeUnwrapErr();
    expect(error.code).toBe("CLI_HOME_UNAVAILABLE");
  });

  test("REQ-POL-02: an invalid policy fails with INVALID_POLICY", async () => {
    const error = (
      await boot(
        setup({ policy: { ...testPolicy, communityCeiling: { auth: true, env: [], spawn: [] } } })
          .deps,
        input(),
      )
    )._unsafeUnwrapErr();
    expect(error.code).toBe("INVALID_POLICY");
  });

  test("a policy source that fails fails the boot with its error", async () => {
    const { deps } = setup();
    const error = (
      await boot({ ...deps, policySource: failingPolicySource() }, input())
    )._unsafeUnwrapErr();
    expect(error.code).toBe("UNEXPECTED_FAILURE");
  });

  test("an unexpected exception becomes a host failure", async () => {
    const { deps } = setup();
    const broken = { ...deps, builtinManifests: null as never };
    const error = (await boot(broken, input()))._unsafeUnwrapErr();
    expect(error.code).toBe("UNEXPECTED_FAILURE");
    expect(error.message).toBe("Erro inesperado na CLI.");
  });
});

describe("boot flow warnings (every one reaches the result, none stops the boot)", () => {
  test("config: invalid value, unknown key and unparseable YAML", async () => {
    const invalid = setup({
      home: { files: { [paths.configFile]: "cli:\n  theme: 42\n  trustedRegistries: [x]\n" } },
    });
    const result = (await boot(invalid.deps, input()))._unsafeUnwrap();
    expect(result.warnings.map((w) => w.code)).toEqual([
      "CONFIG_UNKNOWN_KEY",
      "CONFIG_INVALID_VALUE",
    ]);
    expect(result.settings.theme).toBe("dark");
    const broken = setup({ home: { files: { [paths.configFile]: "cli: [" } } });
    expect(await boot(broken.deps, input()).then(codes)).toEqual(["CONFIG_UNPARSEABLE"]);
  });

  test("state: newer schema, orphan entry and invalid entry", async () => {
    const newer = setup({
      home: { files: { [paths.addonsStateFile]: '{"schemaVersion":9,"addons":{}}' } },
    });
    expect(await boot(newer.deps, input()).then(codes)).toEqual(["STATE_NEWER_SCHEMA"]);
    const orphan = setup({
      home: {
        files: {
          [paths.addonsStateFile]: JSON.stringify({
            schemaVersion: 1,
            addons: {
              "@acme/gone": {
                enabled: true,
                origin: "registry",
                installedAt: "x",
                grants: { env: [] },
              },
              bad: 1,
            },
          }),
        },
      },
    });
    // `.then(codes)` on a ResultAsync widens to `unknown`, so await first.
    expect(codes(await boot(orphan.deps, input())).sort()).toEqual([
      "STATE_INVALID_ENTRY",
      "STATE_ORPHAN",
      "STATE_SELECTOR_MISSING",
    ]);
  });

  test("secrets: wide permissions, and the file is still read", async () => {
    const { deps } = setup({
      home: {
        files: { [paths.secretsFile]: JSON.stringify({ addons: { skills: { token: "t" } } }) },
        modes: { [paths.secretsFile]: 0o100644 },
      },
    });
    const result = (await boot(deps, input()))._unsafeUnwrap();
    expect(result.warnings.map((w) => w.code)).toEqual(["SECRETS_MODE"]);
    expect(result.secrets).toEqual({ skills: { token: "t" } });
  });

  test("an unreadable file and an unreadable addon home degrade to warnings", async () => {
    const { deps } = setup({ home: { unreadable: [paths.configFile] }, addonHomeFails: true });
    expect(await boot(deps, input()).then(codes)).toEqual([
      "FILE_UNREADABLE",
      "ADDON_HOME_UNREADABLE",
    ]);
  });

  test("addon home warnings pass through", async () => {
    const { deps } = setup();
    const withWarning = {
      ...deps,
      addonHome: memoryAddonHome([], [{ code: "ADDON_HOME_POINTER", message: "m" }]),
    };
    expect(await boot(withWarning, input()).then(codes)).toEqual(["ADDON_HOME_POINTER"]);
  });

  test("cache: corrupt file is rebuilt with one warning; unwritable cache warns", async () => {
    const corrupt = setup({ home: { files: { [paths.manifestCache]: "{" } } });
    expect(await boot(corrupt.deps, input()).then(codes)).toEqual(["CACHE_REBUILT"]);
    const unwritable = setup({
      home: { writeFails: true },
      packages: [pkg("@acme/skills")],
      modules: { "/g/@acme/skills": manifestSource("skills") },
    });
    expect(await boot(unwritable.deps, input()).then(codes)).toEqual(["CACHE_WRITE_FAILED"]);
  });

  test("REQ-DISC-05: a broken addon is skipped with its code, others run and it is not re-imported", async () => {
    const { deps, importer } = setup({
      packages: [pkg("@acme/old"), pkg("@acme/skills")],
      modules: {
        "/g/@acme/old": manifestSource("old", { apiVersion: 2 }),
        "/g/@acme/skills": manifestSource("skills"),
      },
    });
    const first = (await boot(deps, input()))._unsafeUnwrap();
    expect(first.warnings.map((w) => w.code)).toEqual(["ADDON_SKIPPED"]);
    expect(first.warnings[0]!.message).toContain("UNSUPPORTED_API_VERSION");
    expect(first.sources.map((s) => s.packageName)).toContain("@acme/skills");
    importer.imported.length = 0;
    await boot(deps, input());
    expect(importer.imported).toEqual([]);
  });

  test("REQ-CMD-01: a path conflict warns naming both addons", async () => {
    const { deps } = setup({
      packages: [pkg("@acme/one"), pkg("@acme/two")],
      modules: {
        "/g/@acme/one": manifestSource("one", {
          commands: [{ path: ["list", "skills"], summary: "x", loadHeadless: async () => ({}) }],
        }),
        "/g/@acme/two": manifestSource("two", {
          commands: [{ path: ["list", "skills"], summary: "y", loadHeadless: async () => ({}) }],
        }),
      },
    });
    const result = (await boot(deps, input()))._unsafeUnwrap();
    expect(result.warnings.map((w) => w.code)).toEqual(["COMMAND_CONFLICT"]);
    expect(result.warnings[0]!.message).toMatch(/one.*two|two.*one/s);
  });

  test("REQ-DISC-08: development directories load as local community addons, uncached", async () => {
    const { deps, home, importer } = setup({ modules: { "/d/mine": manifestSource("mine") } });
    const result = (await boot(deps, input({ devDirectories: ["/d/mine"] })))._unsafeUnwrap();
    const dev = result.sources.find((s) => s.kind === "dev")!;
    expect(dev).toMatchObject({ origin: "local", trustTier: "community", packageName: "mine" });
    expect(importer.imported).toEqual(["/d/mine"]);
    expect(Object.keys(JSON.parse(home.files[paths.manifestCache]!).entries)).toEqual([]);
    importer.imported.length = 0;
    await boot(deps, input({ devDirectories: ["/d/mine"] }));
    expect(importer.imported).toEqual(["/d/mine"]);
  });

  test("REQ-DISC-08: development directories are ignored (and not imported) when the policy forbids community addons", async () => {
    const { deps, importer } = setup({
      policy: { ...testPolicy, allowCommunityAddons: false },
      modules: { "/d/mine": manifestSource("mine") },
    });
    const result = (await boot(deps, input({ devDirectories: ["/d/mine"] })))._unsafeUnwrap();
    expect(result.warnings.map((w) => w.code)).toEqual(["DEV_ADDONS_IGNORED"]);
    expect(importer.imported).toEqual([]);
  });

  test("a development directory that fails to load is skipped with a warning", async () => {
    const { deps } = setup();
    expect(await boot(deps, input({ devDirectories: ["/d/missing"] })).then(codes)).toEqual([
      "ADDON_SKIPPED",
    ]);
  });

  test("a disabled addon is registered nowhere but listed", async () => {
    const { deps } = setup({
      packages: [pkg("@acme/off")],
      modules: { "/g/@acme/off": manifestSource("off") },
      home: {
        files: {
          [paths.addonsStateFile]: JSON.stringify({
            schemaVersion: 1,
            addons: {
              "@acme/off": {
                enabled: false,
                origin: "registry",
                installedAt: "x",
                grants: { env: [] },
              },
            },
          }),
        },
      },
    });
    const result = (await boot(deps, input()))._unsafeUnwrap();
    expect(result.sources.map((s) => s.packageName)).not.toContain("@acme/off");
    expect(result.installedViews.map((s) => s.packageName)).toEqual(["@acme/off"]);
    expect(findNode(result.tree, ["off"])).toBeUndefined();
  });

  test("MODULAR_CLI_REBUILD_CACHE forces a rebuild", async () => {
    const { deps, importer } = setup({
      packages: [pkg("@acme/skills")],
      modules: { "/g/@acme/skills": manifestSource("skills") },
    });
    await boot(deps, input());
    importer.imported.length = 0;
    await boot(deps, input({ rebuildCache: true }));
    expect(importer.imported).toEqual(["/g/@acme/skills"]);
  });
});
