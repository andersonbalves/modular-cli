import fc from "fast-check";
import { describe, expect, test } from "vitest";
import {
  CACHE_SCHEMA_VERSION,
  decodeCache,
  encodeCache,
  entryOfOutcome,
  keyOf,
  secretFlagsOf,
  toManifestData,
  type CacheEntry,
  type ManifestCache,
} from "./cache-entry.js";
import { applyPlan, planCache, planChangesCache } from "./plan-cache.js";
import type { InstalledPackage } from "./reconcile-installed.js";
import { cliError, defineAddon, defineCommand } from "@modular-cli/sdk";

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
  const a = pkg("@acme/a");
  const b = pkg("@acme/b");

  test("same key keeps the entry", () => {
    expect(planCache({ installed: [a, b], cache: cacheOf("1", a, b), cliVersion: "1" })).toEqual({
      keep: ["@acme/a", "@acme/b"],
      rebuild: [],
      drop: [],
    });
  });

  test.each([
    ["version", { version: "2.0.0" }],
    ["integrity", { integrity: "sha512-other" }],
    ["resolved", { resolved: "https://evil.test/a.tgz" }],
  ])("a changed %s rebuilds only that package", (_name, change) => {
    const plan = planCache({
      installed: [pkg("@acme/a", change), b],
      cache: cacheOf("1", a, b),
      cliVersion: "1",
    });
    expect(plan).toEqual({ keep: ["@acme/b"], rebuild: ["@acme/a"], drop: [] });
  });

  test("a different CLI version rebuilds everything once", () => {
    const plan = planCache({ installed: [a, b], cache: cacheOf("1", a, b), cliVersion: "2" });
    expect(plan.rebuild).toEqual(["@acme/a", "@acme/b"]);
    expect(plan.keep).toEqual([]);
  });

  test("force rebuilds everything", () => {
    expect(
      planCache({ installed: [a], cache: cacheOf("1", a), cliVersion: "1", force: true }).rebuild,
    ).toEqual(["@acme/a"]);
  });

  test("a missing cache rebuilds everything and a new package is rebuilt", () => {
    expect(planCache({ installed: [a], cache: undefined, cliVersion: "1" }).rebuild).toEqual([
      "@acme/a",
    ]);
    expect(planCache({ installed: [a, b], cache: cacheOf("1", a), cliVersion: "1" })).toEqual({
      keep: ["@acme/a"],
      rebuild: ["@acme/b"],
      drop: [],
    });
  });

  test("an uninstalled package is dropped", () => {
    const plan = planCache({ installed: [a], cache: cacheOf("1", a, b), cliVersion: "1" });
    expect(plan.drop).toEqual(["@acme/b"]);
    expect(planChangesCache(plan)).toBe(true);
    expect(planChangesCache({ keep: ["x"], rebuild: [], drop: [] })).toBe(false);
  });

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

  test("applyPlan ignores a kept name missing from the current cache", () => {
    const next = applyPlan(undefined, { keep: ["@acme/a"], rebuild: [], drop: [] }, {}, "1");
    expect(next.entries).toEqual({});
  });
});

describe("REQ-DISC-02 cache content", () => {
  const manifest = defineAddon({
    id: "skills",
    name: "Skills",
    version: "1.0.0",
    apiVersion: 1,
    description: "Skills",
    permissions: { env: ["GITHUB_TOKEN"] },
    configFields: [{ key: "limit", description: "n", type: "number" }],
    commands: [
      defineCommand({
        path: ["skills", "list"],
        summary: "Lista",
        description: "Lista tudo",
        examples: ["skills list"],
        args: [{ name: "filter" }],
        options: [{ name: "all", type: "boolean", short: "a" }],
        loadHeadless: async () => ({
          execute: () => {
            throw new Error("never");
          },
        }),
      }),
    ],
    loadConfigSchema: async () => {
      throw new Error("never");
    },
  });

  test("the cache holds data only: no functions", () => {
    const data = toManifestData(manifest);
    const text = JSON.stringify(data);
    expect(text).not.toContain("loadHeadless");
    expect(text).not.toContain("loadConfigSchema");
    expect(data.commands[0]).toEqual({
      path: ["skills", "list"],
      summary: "Lista",
      description: "Lista tudo",
      examples: ["skills list"],
      args: [{ name: "filter" }],
      options: [{ name: "all", type: "boolean", short: "a" }],
    });
    expect(data.permissions).toEqual({ env: ["GITHUB_TOKEN"] });
  });

  test("a minimal manifest has empty permissions and fields", () => {
    const minimal = toManifestData({
      id: "a",
      name: "A",
      version: "1",
      apiVersion: 1,
      description: "d",
      commands: [],
      commandPrefix: "pre",
      permissions: { auth: true },
    });
    expect(minimal).toMatchObject({
      commandPrefix: "pre",
      permissions: { auth: true },
      configFields: [],
    });
  });

  test("entryOfOutcome stores valid manifests and the code of invalid ones", () => {
    const key = { version: "1" };
    expect(entryOfOutcome(key, { manifest }).status).toBe("valid");
    expect(
      entryOfOutcome(key, { error: cliError.validation("UNSUPPORTED_API_VERSION", "x") }),
    ).toEqual({
      key,
      status: "invalid",
      error: "UNSUPPORTED_API_VERSION",
    });
  });

  test("encode/decode round trip", () => {
    const cache = cacheOf("1", pkg("@acme/a"));
    expect(decodeCache(encodeCache(cache))).toEqual({ kind: "ok", cache });
  });

  test("decode: absent, corrupt and structurally invalid files", () => {
    expect(decodeCache(undefined)).toEqual({ kind: "absent" });
    for (const text of [
      "{",
      "[]",
      "null",
      JSON.stringify({ schemaVersion: 2, cliVersion: "1", entries: {} }),
      JSON.stringify({ schemaVersion: 1, cliVersion: 1, entries: {} }),
      JSON.stringify({ schemaVersion: 1, cliVersion: "1", entries: [] }),
      JSON.stringify({
        schemaVersion: 1,
        cliVersion: "1",
        entries: { a: { key: {}, status: "valid" } },
      }),
      JSON.stringify({
        schemaVersion: 1,
        cliVersion: "1",
        entries: { a: { key: { version: "1" }, status: "invalid" } },
      }),
      JSON.stringify({
        schemaVersion: 1,
        cliVersion: "1",
        entries: { a: { key: { version: "1" }, status: "valid", manifest: { id: "a" } } },
      }),
    ]) {
      expect(decodeCache(text)).toEqual({ kind: "corrupt" });
    }
  });

  test("decode never throws on arbitrary text (property)", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json()), (text) => {
        expect(["corrupt", "ok"]).toContain(decodeCache(text).kind);
      }),
    );
  });

  test("an invalid entry round-trips", () => {
    const cache: ManifestCache = {
      schemaVersion: 1,
      cliVersion: "1",
      entries: {
        "@acme/x": { key: { version: "1" }, status: "invalid", error: "INVALID_MANIFEST" },
      },
    };
    expect(decodeCache(encodeCache(cache))).toEqual({ kind: "ok", cache });
  });
});

describe("secret config fields", () => {
  test("the secret flag is read from the raw manifest, which the SDK validator drops", () => {
    const raw = {
      configFields: [
        { key: "token", description: "t", type: "string", secret: true },
        { key: "limit", description: "l", type: "number", secret: false },
        null,
        { description: "no key", secret: true },
      ],
    };
    const manifest = defineAddon({
      id: "skills",
      name: "S",
      version: "1",
      apiVersion: 1,
      description: "d",
      commands: [],
      configFields: [
        { key: "token", description: "t", type: "string" },
        { key: "limit", description: "l", type: "number" },
      ],
    });
    expect(toManifestData(manifest, raw).configFields).toEqual([
      { key: "token", description: "t", type: "string", secret: true },
      { key: "limit", description: "l", type: "number" },
    ]);
    expect(toManifestData(manifest).configFields.some((field) => "secret" in field)).toBe(false);
    expect(secretFlagsOf(undefined).size).toBe(0);
    expect(secretFlagsOf({ configFields: "x" }).size).toBe(0);
  });
});
