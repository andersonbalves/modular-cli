import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { testPolicy } from "../policy/policy-fixtures.js";
import { buildCatalog } from "./catalog.js";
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

describe("REQ-DIAG-02 catalog projection", () => {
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
