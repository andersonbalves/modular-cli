import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { effectivePermissions, type PermissionInput } from "./effective-permissions.js";
import { testPolicy } from "./policy-fixtures.js";

const official = (over: Partial<PermissionInput>): PermissionInput => ({
  packageName: "@acme/skills",
  trustTier: "official",
  origin: "registry",
  declared: {},
  grantedEnv: [],
  ...over,
});

describe("REQ-POL-04 effectivePermissions", () => {
  test("official addon declaring env above its ceiling is cut and reported", () => {
    const result = effectivePermissions(testPolicy, official({ declared: { env: ["A", "B"] } }));
    expect(result.effective).toEqual({ auth: false, env: ["A"] });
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
    expect(effectivePermissions(testPolicy, { ...base, grantedEnv: [] }).effective.env).toEqual([]);
    expect(
      effectivePermissions(testPolicy, { ...base, grantedEnv: ["TOKEN"] }).effective.env,
    ).toEqual(["TOKEN"]);
  });

  test("community env is limited by the community ceiling", () => {
    const narrow = { ...testPolicy, communityCeiling: { auth: false, env: ["ONLY"] } };
    const result = effectivePermissions(narrow, {
      packageName: "@x/y",
      trustTier: "community",
      origin: "registry",
      declared: { env: ["ONLY", "OTHER"] },
      grantedEnv: ["ONLY", "OTHER"],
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
    });
    expect(result.effective.env).toEqual(["HOME"]);
    expect(result.aboveCeiling).toEqual(["SECRET"]);
  });

  test("a non-community package unknown to the policy gets nothing", () => {
    const result = effectivePermissions(
      testPolicy,
      official({ packageName: "@nope/x", declared: { auth: true, env: ["A"] } }),
    );
    expect(result.effective).toEqual({ auth: false, env: [] });
  });

  test("duplicates in the declaration are collapsed", () => {
    const result = effectivePermissions(testPolicy, official({ declared: { env: ["A", "A"] } }));
    expect(result.effective.env).toEqual(["A"]);
  });

  test("effective ⊆ declared ∩ ceiling, and community auth is false (property)", () => {
    const names = fc.constantFrom("A", "B", "HOME", "TOKEN");
    const input = fc.record({
      packageName: fc.constantFrom("@acme/skills", "@x/y", "@modular-cli/addon-manager"),
      trustTier: fc.constantFrom("builtin", "official", "community"),
      origin: fc.constantFrom("registry", "tarball", "local"),
      declared: fc.record(
        { auth: fc.boolean(), env: fc.array(names, { maxLength: 4 }) },
        { requiredKeys: [] },
      ),
      grantedEnv: fc.array(names, { maxLength: 4 }),
    });
    fc.assert(
      fc.property(input, (value) => {
        const { effective } = effectivePermissions(testPolicy, value);
        const ceiling =
          value.trustTier === "community"
            ? testPolicy.communityCeiling
            : ([...testPolicy.modules, ...testPolicy.catalog].find(
                (entry) => entry.packageName === value.packageName,
              )?.ceiling ?? { auth: false, env: [] });
        for (const name of effective.env) {
          expect(value.declared.env ?? []).toContain(name);
          expect(ceiling.env.includes("*") || ceiling.env.includes(name)).toBe(true);
        }
        if (effective.auth) {
          expect(value.declared.auth).toBe(true);
          expect(ceiling.auth).toBe(true);
          expect(value.trustTier).not.toBe("community");
        }
      }),
    );
  });
});
