import { describe, expect, test } from "vitest";
import { entryDirectory, isWatchRequest, planWatch, type WatchFacts } from "./watch-plan.js";

const base: WatchFacts = {
  argv: ["--watch", "hello", "say", "--json"],
  ci: false,
  developmentDirs: ["/work/addon"],
  packageJsons: { "/work/addon": { exports: { ".": { default: "./dist/index.js" } } } },
  extraRoots: [],
};

describe("REQ-CMD-11 flag position", () => {
  test("only a leading --watch is a watch request", () => {
    expect(isWatchRequest(["--watch", "x"])).toBe(true);
    expect(isWatchRequest(["tail", "logs", "--watch"])).toBe(false);
    expect(isWatchRequest([])).toBe(false);
  });

  test("the child gets the arguments without the leading flag, untouched otherwise", () => {
    const plan = planWatch({ ...base, argv: ["--watch", "tail", "--watch", "a b;rm -rf"] });
    expect(plan._unsafeUnwrap().childArgv).toEqual(["tail", "--watch", "a b;rm -rf"]);
  });
});

describe("REQ-WATCH-05 guards", () => {
  test("CI fails with WATCH_IN_CI and exit category VALIDATION", () => {
    const error = planWatch({ ...base, ci: true })._unsafeUnwrapErr();
    expect(error).toMatchObject({ category: "VALIDATION", code: "WATCH_IN_CI" });
  });

  test("CI wins over nothing to watch", () => {
    const error = planWatch({ ...base, ci: true, developmentDirs: [] })._unsafeUnwrapErr();
    expect(error.code).toBe("WATCH_IN_CI");
  });

  test("no directory and no extra root fails with a hint naming the variable", () => {
    const error = planWatch({ ...base, developmentDirs: [], packageJsons: {} })._unsafeUnwrapErr();
    expect(error).toMatchObject({ category: "VALIDATION", code: "NOTHING_TO_WATCH" });
    expect(error.hint).toContain("MODULAR_CLI_DEV_ADDONS");
  });

  test("an extra root alone is enough to watch", () => {
    const plan = planWatch({ ...base, developmentDirs: [], extraRoots: ["/host/dist"] });
    expect(plan._unsafeUnwrap().roots).toEqual(["/host/dist"]);
  });
});

describe("REQ-WATCH-02 roots", () => {
  test("a development directory contributes its package.json and entry directory", () => {
    expect(planWatch(base)._unsafeUnwrap().roots).toEqual([
      "/work/addon/package.json",
      "/work/addon/dist",
    ]);
  });

  test("extra roots follow and duplicates collapse", () => {
    const plan = planWatch({ ...base, extraRoots: ["/work/addon/dist", "/host/dist"] });
    expect(plan._unsafeUnwrap().roots).toEqual([
      "/work/addon/package.json",
      "/work/addon/dist",
      "/host/dist",
    ]);
  });

  test("a directory whose package.json could not be read still watches package.json", () => {
    const plan = planWatch({ ...base, packageJsons: {} });
    expect(plan._unsafeUnwrap().roots).toEqual(["/work/addon/package.json"]);
  });

  test("entry resolution handles strings, conditions, nested conditions and main", () => {
    expect(entryDirectory("/a", { exports: "./lib/i.js" })).toBe("/a/lib");
    expect(entryDirectory("/a", { exports: { ".": "./out/i.js" } })).toBe("/a/out");
    expect(
      entryDirectory("/a", {
        exports: { ".": { types: "./t.d.ts", import: { default: "./esm/i.js" } } },
      }),
    ).toBe("/a/esm");
    expect(entryDirectory("/a", { main: "build/i.js" })).toBe("/a/build");
    expect(entryDirectory("/a", {})).toBeUndefined();
    expect(entryDirectory("/a", null)).toBeUndefined();
  });
});
