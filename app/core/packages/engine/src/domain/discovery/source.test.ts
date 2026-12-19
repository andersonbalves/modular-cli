import { describe, expect, test } from "vitest";
import { testPolicy } from "../policy/policy-fixtures.js";
import type { Policy } from "../policy/policy.js";
import type { CacheEntry, ManifestData } from "./cache-entry.js";
import type { InstalledAddon } from "./reconcile-installed.js";
import {
  buildSources,
  isCatalogPackage,
  isPolicyModule,
  type DevAddon,
  type SourceInput,
} from "./source.js";

const manifest = (id: string, over: Partial<ManifestData> = {}): ManifestData => ({
  id,
  apiVersion: 1,
  description: id,
  commands: [{ path: [id, "run"], summary: "x", args: [], options: [] }],
  permissions: {},
  configFields: [],
  ...over,
});

const installed = (name: string, over: Partial<InstalledAddon> = {}): InstalledAddon => ({
  packageName: name,
  version: "1.0.0",
  resolved: "https://registry.acme.test/x.tgz",
  directory: `/g/${name}`,
  origin: "registry",
  enabled: true,
  grantedEnv: [],
  grantedSpawn: [],
  ...over,
});

const valid = (id: string, over: Partial<ManifestData> = {}): CacheEntry => ({
  key: { version: "1.0.0" },
  status: "valid",
  manifest: manifest(id, over),
});

const base = (over: Partial<SourceInput> = {}): SourceInput => ({
  policy: testPolicy,
  builtinManifests: {
    "@modular-cli/addon-manager": manifest("addon-manager"),
    "@modular-cli/addon-skills": manifest("addon-skills"),
    "@unlisted/thing": manifest("thing"),
  },
  installed: [],
  cacheEntries: {},
  devAddons: [],
  devRequested: false,
  ...over,
});

const names = (input: SourceInput): string[] =>
  buildSources(input).sources.map((s) => `${s.kind}:${s.packageName}`);

describe("REQ-DISC-01 source order", () => {
  test("modules, then built-ins, then installed, then development directories", () => {
    const dev: DevAddon = {
      directory: "/d/mine",
      packageName: "mine",
      outcome: { manifest: manifest("mine") },
    };
    expect(
      names(
        base({
          installed: [installed("@acme/skills")],
          cacheEntries: { "@acme/skills": valid("skills") },
          devAddons: [dev],
          devRequested: true,
        }),
      ),
    ).toEqual([
      "module:@modular-cli/addon-manager",
      "builtin:@modular-cli/addon-skills",
      "installed:@acme/skills",
      "dev:mine",
    ]);
  });

  test("release packages the policy does not list are never sources", () => {
    expect(names(base())).not.toContain("builtin:@unlisted/thing");
  });

  test("a disabled installed addon is not registered but is still listed", () => {
    const result = buildSources(
      base({
        installed: [installed("@acme/off", { enabled: false })],
        cacheEntries: { "@acme/off": valid("off") },
      }),
    );
    expect(result.sources.map((s) => s.packageName)).not.toContain("@acme/off");
    expect(result.installedViews.map((s) => [s.packageName, s.enabled])).toEqual([
      ["@acme/off", false],
    ]);
    expect(result.warnings).toEqual([]);
  });
});

describe("installed sources", () => {
  test("trust and effective permissions come from the policy and the lockfile", () => {
    const [official] = buildSources(
      base({
        installed: [installed("@acme/skills", { resolved: "https://registry.acme.test/s.tgz" })],
        cacheEntries: { "@acme/skills": valid("skills", { permissions: { env: ["A", "B"] } }) },
      }),
    ).installedViews;
    expect(official).toMatchObject({
      trustTier: "official",
      effective: { auth: false, env: ["A"] },
      aboveCeiling: ["B"],
      origin: "registry",
      version: "1.0.0",
    });
  });

  test("a catalog package installed from a tarball is community and needs grants", () => {
    const [tarball] = buildSources(
      base({
        installed: [
          installed("@acme/skills", {
            origin: "tarball",
            resolved: "file:s.tgz",
            grantedEnv: ["A"],
          }),
        ],
        cacheEntries: {
          "@acme/skills": valid("skills", { permissions: { env: ["A"], auth: true } }),
        },
      }),
    ).installedViews;
    expect(tarball).toMatchObject({
      trustTier: "community",
      effective: { auth: false, env: ["A"] },
    });
  });

  test("an invalid entry is skipped with a warning naming the package and the code", () => {
    const result = buildSources(
      base({
        installed: [installed("@acme/old")],
        cacheEntries: {
          "@acme/old": {
            key: { version: "1" },
            status: "invalid",
            error: "UNSUPPORTED_API_VERSION",
          },
        },
      }),
    );
    expect(result.sources.map((s) => s.packageName)).not.toContain("@acme/old");
    expect(result.warnings).toHaveLength(1);
    expect(result.warnings[0]!.message).toContain("@acme/old");
    expect(result.warnings[0]!.message).toContain("UNSUPPORTED_API_VERSION");
    expect(result.installedViews[0]!.cache).toEqual({
      status: "invalid",
      errorCode: "UNSUPPORTED_API_VERSION",
    });
  });

  test("a package with no cache entry is treated as a load failure", () => {
    const result = buildSources(base({ installed: [installed("@acme/lost")] }));
    expect(result.warnings[0]!.message).toContain("ADDON_LOAD_FAILED");
  });

  test("a same-named module from the addon home is a community addon", () => {
    const [view] = buildSources(
      base({
        installed: [installed("@modular-cli/addon-manager")],
        cacheEntries: { "@modular-cli/addon-manager": valid("addon-manager") },
      }),
    ).installedViews;
    expect(view!.trustTier).toBe("community");
  });

  test("community addons are skipped when the policy forbids them", () => {
    const policy: Policy = { ...testPolicy, allowCommunityAddons: false };
    const result = buildSources(
      base({ policy, installed: [installed("@x/y")], cacheEntries: { "@x/y": valid("y") } }),
    );
    expect(result.sources.map((s) => s.packageName)).not.toContain("@x/y");
    expect(result.warnings.map((w) => w.code)).toEqual(["ADDON_BLOCKED"]);
  });
});

describe("REQ-DISC-08 development directories", () => {
  const dev: DevAddon = {
    directory: "/d/mine",
    packageName: "mine",
    outcome: {
      manifest: manifest("mine", { permissions: { auth: true, env: ["X"], spawn: ["devin"] } }),
    },
  };

  test("are local, community and receive their declarations without a grant, never auth", () => {
    const [source] = buildSources(base({ devAddons: [dev], devRequested: true })).sources.filter(
      (s) => s.kind === "dev",
    );
    expect(source).toMatchObject({
      origin: "local",
      trustTier: "community",
      directory: "/d/mine",
      effective: { auth: false, env: ["X"], spawn: ["devin"] },
    });
  });

  test("are ignored with a warning when the policy forbids community addons", () => {
    const result = buildSources(
      base({
        policy: { ...testPolicy, allowCommunityAddons: false },
        devAddons: [dev],
        devRequested: true,
      }),
    );
    expect(result.sources.some((s) => s.kind === "dev")).toBe(false);
    expect(result.warnings.map((w) => w.code)).toEqual(["DEV_ADDONS_IGNORED"]);
  });

  test("a directory that failed to load is skipped with a warning", () => {
    const result = buildSources(
      base({
        devAddons: [
          { directory: "/d/bad", packageName: "bad", outcome: { errorCode: "INVALID_MANIFEST" } },
        ],
        devRequested: true,
      }),
    );
    expect(result.sources.some((s) => s.kind === "dev")).toBe(false);
    expect(result.warnings[0]!.message).toContain("/d/bad");
  });

  test("no warning when nothing was requested", () => {
    expect(
      buildSources(base({ policy: { ...testPolicy, allowCommunityAddons: false } })).warnings,
    ).toEqual([]);
  });
});

test("policy membership helpers", () => {
  expect(isPolicyModule(testPolicy, "@modular-cli/addon-manager")).toBe(true);
  expect(isPolicyModule(testPolicy, "@acme/skills")).toBe(false);
  expect(isCatalogPackage(testPolicy, "@acme/skills")).toBe(true);
  expect(isCatalogPackage(testPolicy, "@x/y")).toBe(false);
});
