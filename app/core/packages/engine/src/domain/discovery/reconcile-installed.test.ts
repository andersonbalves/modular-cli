import { describe, expect, test } from "vitest";
import type { AddonStateEntry } from "../home/decode-state.js";
import { entryOfPackage, generationOfPointer, installedPackagesOf } from "./read-installed.js";
import {
  originOfResolved,
  reconcileInstalled,
  type InstalledPackage,
} from "./reconcile-installed.js";

const pkg = (
  name: string,
  resolved = `https://registry.acme.test/${name}.tgz`,
): InstalledPackage => ({
  packageName: name,
  version: "1.0.0",
  integrity: "sha512-x",
  resolved,
  directory: `/g/node_modules/${name}`,
});

const state = (over: Partial<AddonStateEntry> = {}): AddonStateEntry => ({
  enabled: true,
  origin: "registry",
  installedAt: "2026-12-11T00:00:00.000Z",
  grants: { env: ["TOKEN"], spawn: [] },
  ...over,
});

describe("REQ-DISC-07 reconcileInstalled", () => {
  test("a package without state is enabled without grants", () => {
    const { installed, warnings } = reconcileInstalled([pkg("@acme/by-hand")], {});
    expect(installed).toEqual([
      {
        ...pkg("@acme/by-hand"),
        origin: "registry",
        enabled: true,
        grantedEnv: [],
        grantedSpawn: [],
      },
    ]);
    expect(warnings).toEqual([]);
  });

  test("state fills in enabled, grants, installedAt and source", () => {
    const { installed } = reconcileInstalled([pkg("@acme/a")], {
      "@acme/a": state({ enabled: false, source: "@acme/a@1" }),
    });
    expect(installed[0]).toMatchObject({
      enabled: false,
      grantedEnv: ["TOKEN"],
      installedAt: "2026-12-11T00:00:00.000Z",
      source: "@acme/a@1",
    });
  });

  test("a state entry without a package is ignored with a warning naming it", () => {
    const { installed, warnings } = reconcileInstalled([], { "@acme/gone": state() });
    expect(installed).toEqual([]);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]!.message).toContain("@acme/gone");
  });

  test("origin comes from the lockfile, not from state", () => {
    const { installed } = reconcileInstalled([pkg("@acme/a", "file:a.tgz")], {
      "@acme/a": state({ origin: "registry" }),
    });
    expect(installed[0]!.origin).toBe("tarball");
  });

  test("originOfResolved", () => {
    expect(originOfResolved("https://r.test/a.tgz")).toBe("registry");
    expect(originOfResolved("HTTP://localhost:48873/a.tgz")).toBe("registry");
    expect(originOfResolved("file:../a.tgz")).toBe("tarball");
    expect(originOfResolved(undefined)).toBe("tarball");
  });
});

describe("installedPackagesOf", () => {
  const lock = {
    packages: {
      "": {},
      "node_modules/@acme/a": {
        version: "1.2.0",
        resolved: "https://r.test/a.tgz",
        integrity: "sha512-a",
      },
      "node_modules/@acme/transitive": { version: "9.0.0" },
      "node_modules/@acme/nover": {},
    },
  };

  test("lists the dependencies that the lockfile confirms", () => {
    const packages = installedPackagesOf(
      { dependencies: { "@acme/a": "^1", "@acme/missing": "1", "@acme/nover": "1" } },
      lock,
      "/g/node_modules",
    );
    expect(packages).toEqual([
      {
        packageName: "@acme/a",
        version: "1.2.0",
        integrity: "sha512-a",
        resolved: "https://r.test/a.tgz",
        directory: "/g/node_modules/@acme/a",
      },
    ]);
  });

  test("a transitive package is not an installed addon", () => {
    expect(installedPackagesOf({ dependencies: {} }, lock, "/g")).toEqual([]);
  });

  test.each([
    [null, lock],
    [{ dependencies: [] }, lock],
    [{ dependencies: { a: "1" } }, null],
    [{ dependencies: { a: "1" } }, { packages: [] }],
  ])("unusable input yields nothing (%#)", (packageJson, lockfile) => {
    expect(installedPackagesOf(packageJson, lockfile, "/g")).toEqual([]);
  });
});

describe("generationOfPointer", () => {
  test.each([
    ["3\n", "3"],
    [" 12 ", "12"],
    [undefined, undefined],
    ["", undefined],
    ["../etc", undefined],
    ["1; rm", undefined],
  ])("%j -> %j", (text, expected) => {
    expect(generationOfPointer(text)).toBe(expected);
  });
});

describe("entryOfPackage", () => {
  test.each([
    [{ exports: "./dist/a.js" }, "./dist/a.js"],
    [{ exports: { ".": { types: "./a.d.ts", default: "./dist/index.js" } } }, "./dist/index.js"],
    [{ exports: { ".": { import: "./esm.js", default: "./cjs.js" } } }, "./esm.js"],
    [{ exports: { import: "./esm.js" } }, "./esm.js"],
    [{ module: "./m.js", main: "./c.js" }, "./m.js"],
    [{ main: "./c.js" }, "./c.js"],
    [{}, "index.js"],
    [null, "index.js"],
    [{ exports: { "./other": "./o.js" } }, "index.js"],
  ])("%j -> %s", (packageJson, expected) => {
    expect(entryOfPackage(packageJson)).toBe(expected);
  });
});
