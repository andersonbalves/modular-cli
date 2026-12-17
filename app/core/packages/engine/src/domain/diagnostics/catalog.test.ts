import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { testPolicy } from "../policy/policy-fixtures.js";
import { buildCatalog, findCommand } from "./catalog.js";
import { snapshotOf, type InstalledFixture } from "./snapshot-fixtures.js";

const builtinManifests = {
  "@modular-cli/addon-manager": {
    id: "addon-manager",
    apiVersion: 1,
    description: "Administração",
    commands: [{ path: ["self", "doctor"], summary: "Diagnóstico", args: [], options: [] }],
    permissions: {},
    configFields: [],
  },
};
const catalogOf = (
  addons: readonly InstalledFixture[],
  overrides: Parameters<typeof snapshotOf>[1] = {},
  devRequested = false,
) =>
  buildCatalog({
    policy: testPolicy,
    builtinManifests,
    snapshot: snapshotOf(addons, overrides),
    devRequested,
  });
const paths = (catalog: ReturnType<typeof catalogOf>) =>
  catalog.commands.map((command) => command.path.join(" "));

describe("REQ-DIAG-02 catalog projection", () => {
  test("REQ-DIAG-02 host and addon commands keep their namespaces in path order", () => {
    const catalog = catalogOf([{ name: "doctor" }, { name: "alpha" }]);
    expect(paths(catalog)).toEqual(["alpha run", "doctor run", "self doctor"]);
    expect(catalog).toMatchObject({ catalogVersion: 1, partial: false, diagnostics: [] });
  });

  test("REQ-DIAG-02 metadata is complete where known and unknown is explicit", () => {
    const catalog = catalogOf([{ name: "alpha" }]);
    expect(findCommand(catalog, ["alpha", "run"])).toEqual({
      path: ["alpha", "run"],
      summary: "Executa alpha",
      origin: { kind: "installed", addonId: "alpha", packageName: "alpha", version: "1.0.0" },
      arguments: [{ name: "name", required: false, variadic: false }],
      options: [{ name: "token", type: "string", required: false, description: "Token" }],
      outputs: "unknown",
      requirements: { auth: true, env: ["HOME"] },
      effects: "unknown",
    });
    expect(findCommand(catalog, ["self", "doctor"])).toMatchObject({
      origin: { kind: "host" },
      effects: "read-only",
      outputs: "health-report",
    });
  });

  test("REQ-DIAG-02 sensitive defaults never reach the catalog", () => {
    expect(JSON.stringify(catalogOf([{ name: "alpha" }]))).not.toContain("secret-canary");
  });

  test.each([
    ["disabled", { name: "alpha", enabled: false }, "ADDON_DISABLED"],
    ["stale", { name: "alpha", cache: "stale" }, "ADDON_METADATA_STALE"],
    ["not cached", { name: "alpha", cache: "missing" }, "ADDON_METADATA_STALE"],
    ["invalid", { name: "alpha", cache: "invalid" }, "ADDON_INVALID"],
  ] as const)(
    "REQ-DIAG-02 a %s addon is omitted and marks the result partial",
    (_s, addon, code) => {
      const catalog = catalogOf([addon]);
      expect(paths(catalog)).toEqual(["self doctor"]);
      expect(catalog.partial).toBe(true);
      expect(catalog.diagnostics).toEqual([{ code, packageName: "alpha" }]);
    },
  );

  test("REQ-DIAG-02 a corrupt cache, a pending journal or dev addons make it partial", () => {
    expect(catalogOf([{ name: "alpha" }], { cache: "{" }).diagnostics).toEqual([
      { code: "CACHE_UNAVAILABLE" },
      { code: "ADDON_METADATA_STALE", packageName: "alpha" },
    ]);
    const pending = catalogOf([{ name: "alpha" }], { journal: "{}" });
    expect(paths(pending)).toEqual(["self doctor"]);
    expect(pending.diagnostics).toEqual([{ code: "JOURNAL_PENDING_RECOVERY" }]);
    expect(catalogOf([], {}, true).diagnostics).toEqual([{ code: "DEV_ADDONS_NOT_INSPECTED" }]);
  });

  test("REQ-DIAG-02 an unknown or unavailable path is not found", () => {
    const catalog = catalogOf([{ name: "alpha", enabled: false }]);
    expect(findCommand(catalog, ["alpha", "run"])).toBeUndefined();
    expect(findCommand(catalog, ["self"])).toBeUndefined();
  });

  test("REQ-DIAG-02 property: installation order never changes the catalog", () => {
    const addons: readonly InstalledFixture[] = [
      { name: "alpha" },
      { name: "beta", enabled: false },
      { name: "gamma", cache: "stale" },
      { name: "delta" },
    ];
    const expected = catalogOf(addons);
    fc.assert(
      fc.property(fc.shuffledSubarray([...addons], { minLength: addons.length }), (shuffled) => {
        expect(catalogOf(shuffled)).toEqual(expected);
      }),
    );
  });
});
