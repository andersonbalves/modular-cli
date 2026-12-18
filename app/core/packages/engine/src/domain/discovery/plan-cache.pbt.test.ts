import fc from "fast-check";
import { describe, expect, test } from "vitest";
import {
  CACHE_SCHEMA_VERSION,
  decodeCache,
  keyOf,
  type CacheEntry,
  type ManifestCache,
} from "./cache-entry.js";
import { applyPlan, planCache } from "./plan-cache.js";
import type { InstalledPackage } from "./reconcile-installed.js";

const pkg = (name: string, over: Partial<InstalledPackage> = {}): InstalledPackage => ({
  packageName: name,
  version: "1.0.0",
  integrity: "sha512-a",
  resolved: "https://r.test/a.tgz",
  directory: `/g/${name}`,
  ...over,
});

const valid = (p: InstalledPackage): CacheEntry => ({
  key: keyOf(p),
  status: "valid",
  manifest: {
    id: "a",
    apiVersion: 1,
    description: "d",
    commands: [],
    permissions: {},
    configFields: [],
  },
});

const cacheOf = (cliVersion: string, ...packages: InstalledPackage[]): ManifestCache => ({
  schemaVersion: CACHE_SCHEMA_VERSION,
  cliVersion,
  entries: Object.fromEntries(packages.map((p) => [p.packageName, valid(p)])),
});

describe("REQ-DISC-03 planCache", () => {
  test("planning after applying a plan keeps everything (idempotence property)", () => {
    const names = fc.constantFrom("@a/1", "@a/2", "@a/3", "@a/4");
    const packages = fc
      .uniqueArray(names, { maxLength: 4 })
      .chain((list) =>
        fc.tuple(
          ...list.map((name) =>
            fc.record({ version: fc.constantFrom("1", "2"), name: fc.constant(name) }),
          ),
        ),
      );
    fc.assert(
      fc.property(
        packages,
        fc.option(packages, { nil: undefined }),
        fc.constantFrom("1", "2"),
        (installedSpec, cachedSpec, cliVersion) => {
          const installed = installedSpec.map((s) => pkg(s.name, { version: s.version }));
          const cached =
            cachedSpec === undefined
              ? undefined
              : cacheOf("1", ...cachedSpec.map((s) => pkg(s.name, { version: s.version })));
          const plan = planCache({ installed, cache: cached, cliVersion });
          const built = Object.fromEntries(
            plan.rebuild.map((name) => [
              name,
              valid(installed.find((p) => p.packageName === name)!),
            ]),
          );
          const next = applyPlan(cached, plan, built, cliVersion);
          const again = planCache({ installed, cache: next, cliVersion });
          expect(again.rebuild).toEqual([]);
          expect(again.drop).toEqual([]);
          expect(again.keep).toHaveLength(installed.length);
        },
      ),
    );
  });
});

describe("REQ-DISC-02 cache content", () => {
  test("decode never throws on arbitrary text (property)", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json()), (text) => {
        expect(["corrupt", "ok"]).toContain(decodeCache(text).kind);
      }),
    );
  });
});
