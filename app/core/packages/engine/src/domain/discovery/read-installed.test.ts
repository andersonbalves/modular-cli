import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { entryOfPackage, generationOfPointer, installedPackagesOf } from "./read-installed.js";

describe("REQ-DISC-07 installed packages", () => {
  test("lists only dependencies the lockfile confirms", () => {
    const installed = installedPackagesOf(
      { dependencies: { a: "1", missing: "1", bad: "1" } },
      {
        packages: {
          "node_modules/a": { version: "1.0.0", integrity: "i", resolved: "r" },
          "node_modules/bad": {},
          "node_modules/extra": { version: "1.0.0" },
        },
      },
      "/nm",
    );
    expect(installed).toEqual([
      {
        packageName: "a",
        version: "1.0.0",
        integrity: "i",
        resolved: "r",
        directory: join("/nm", "a"),
      },
    ]);
    expect(installedPackagesOf(null, {}, "/nm")).toEqual([]);
    expect(installedPackagesOf({}, {}, "/nm")).toEqual([]);
  });

  test.each([
    [" 3\n", "3"],
    ["a", undefined],
    ["", undefined],
    [undefined, undefined],
  ])("pointer %o names generation %o", (text, generation) => {
    expect(generationOfPointer(text)).toBe(generation);
  });

  test.each([
    [{ exports: "./a.js", main: "m.js" }, "./a.js"],
    [{ exports: { ".": { types: "t", import: { default: "./i.js" } } } }, "./i.js"],
    [{ exports: { require: "c.js" }, module: "e.js", main: "m.js" }, "e.js"],
    [{ main: "m.js" }, "m.js"],
    [{}, "index.js"],
    [null, "index.js"],
  ])("entry of %o is %s", (packageJson, entry) => {
    expect(entryOfPackage(packageJson)).toBe(entry);
  });
});
