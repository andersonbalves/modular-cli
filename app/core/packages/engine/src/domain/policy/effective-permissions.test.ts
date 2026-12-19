import { describe, expect, test } from "vitest";
import { effectivePermissions, type PermissionInput } from "./effective-permissions.js";
import { testPolicy } from "./policy-fixtures.js";

const official = (over: Partial<PermissionInput>): PermissionInput => ({
  packageName: "@acme/skills",
  trustTier: "official",
  origin: "registry",
  declared: {},
  grantedEnv: [],
  grantedSpawn: [],
  ...over,
});

describe("REQ-POL-04 effectivePermissions", () => {
  test("official addon declaring env above its ceiling is cut and reported", () => {
    const result = effectivePermissions(testPolicy, official({ declared: { env: ["A", "B"] } }));
    expect(result.effective).toEqual({ auth: false, env: ["A"], spawn: [] });
    expect(result.aboveCeiling).toEqual(["B"]);
  });

  test("official addon keeps auth when its ceiling has it", () => {
    const result = effectivePermissions(testPolicy, official({ declared: { auth: true } }));
    expect(result.effective.auth).toBe(true);
    expect(result.aboveCeiling).toEqual([]);
  });

  test("auth above the ceiling is denied and reported", () => {
    const result = effectivePermissions(
      testPolicy,
      official({
        packageName: "@modular-cli/addon-skills",
        trustTier: "builtin",
        declared: { auth: true },
      }),
    );
    expect(result.effective.auth).toBe(false);
    expect(result.aboveCeiling).toEqual(["auth"]);
  });

  test("community auth is never granted, even when state records it", () => {
    const result = effectivePermissions(testPolicy, {
      packageName: "@x/y",
      trustTier: "community",
      origin: "registry",
      declared: { auth: true },
      grantedEnv: [],
      grantedSpawn: [],
    });
    expect(result.effective.auth).toBe(false);
    expect(result.aboveCeiling).toEqual(["auth"]);
  });

  test("community env needs a grant", () => {
    const base = {
      packageName: "@x/y",
      trustTier: "community",
      origin: "registry",
      declared: { env: ["TOKEN"] },
    } as const;
    const withEnv = (grantedEnv: string[]) =>
      effectivePermissions(testPolicy, { ...base, grantedEnv, grantedSpawn: [] }).effective.env;
    expect(withEnv([])).toEqual([]);
    expect(withEnv(["TOKEN"])).toEqual(["TOKEN"]);
  });

  test("community env is limited by the community ceiling", () => {
    const narrow = { ...testPolicy, communityCeiling: { auth: false, env: ["ONLY"], spawn: [] } };
    const result = effectivePermissions(narrow, {
      packageName: "@x/y",
      trustTier: "community",
      origin: "registry",
      declared: { env: ["ONLY", "OTHER"] },
      grantedEnv: ["ONLY", "OTHER"],
      grantedSpawn: [],
    });
    expect(result.effective.env).toEqual(["ONLY"]);
    expect(result.aboveCeiling).toEqual(["OTHER"]);
  });

  test("auth is denied for tarball origin even for a catalog package", () => {
    const result = effectivePermissions(
      testPolicy,
      official({ origin: "tarball", declared: { auth: true } }),
    );
    expect(result.effective.auth).toBe(false);
  });

  test("a module receives its ceiling without a grant", () => {
    const result = effectivePermissions(testPolicy, {
      packageName: "@modular-cli/addon-manager",
      trustTier: "builtin",
      origin: "registry",
      declared: { env: ["HOME", "SECRET"] },
      grantedEnv: [],
      grantedSpawn: [],
    });
    expect(result.effective.env).toEqual(["HOME"]);
    expect(result.aboveCeiling).toEqual(["SECRET"]);
  });

  test("a non-community package unknown to the policy gets nothing", () => {
    const result = effectivePermissions(
      testPolicy,
      official({ packageName: "@nope/x", declared: { auth: true, env: ["A"] } }),
    );
    expect(result.effective).toEqual({ auth: false, env: [], spawn: [] });
  });

  test("duplicates in the declaration are collapsed", () => {
    const result = effectivePermissions(testPolicy, official({ declared: { env: ["A", "A"] } }));
    expect(result.effective.env).toEqual(["A"]);
  });

  test("community spawn needs a grant", () => {
    const base = {
      packageName: "@x/y",
      trustTier: "community",
      origin: "registry",
      declared: { spawn: ["devin"] },
      grantedEnv: [],
    } as const;
    const withSpawn = (grantedSpawn: string[]) =>
      effectivePermissions(testPolicy, { ...base, grantedSpawn }).effective.spawn;
    expect(withSpawn([])).toEqual([]);
    expect(withSpawn(["devin"])).toEqual(["devin"]);
    expect(withSpawn(["bash"])).toEqual([]);
  });

  test("a catalog ceiling limits spawn and reports the excess", () => {
    const policy = {
      ...testPolicy,
      catalog: testPolicy.catalog.map((entry) =>
        entry.packageName === "@acme/skills"
          ? { ...entry, ceiling: { ...entry.ceiling, spawn: ["devin"] } }
          : entry,
      ),
    };
    const result = effectivePermissions(
      policy,
      official({ declared: { spawn: ["devin", "bash"] } }),
    );
    expect(result.effective.spawn).toEqual(["devin"]);
    expect(result.aboveCeiling).toEqual(["bash"]);
  });

  test("a module's own ceiling gives no spawn by default", () => {
    const result = effectivePermissions(testPolicy, {
      packageName: "@modular-cli/addon-manager",
      trustTier: "builtin",
      origin: "registry",
      declared: { spawn: ["devin"] },
      grantedEnv: [],
      grantedSpawn: ["devin"],
    });
    expect(result.effective.spawn).toEqual([]);
    expect(result.aboveCeiling).toEqual(["devin"]);
  });

  test("a development directory receives declared ∩ community ceiling without a grant, never auth", () => {
    const result = effectivePermissions(testPolicy, {
      packageName: "dev-addon",
      trustTier: "community",
      origin: "local",
      declared: { spawn: ["devin"], env: ["TOKEN"], auth: true },
      grantedEnv: [],
      grantedSpawn: [],
    });
    expect(result.effective).toEqual({ auth: false, env: ["TOKEN"], spawn: ["devin"] });
  });
});
