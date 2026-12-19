import { describe, expect, test } from "vitest";
import {
  directoryPrefix,
  isSharedSpecifier,
  mustUseHostCopy,
  packageRootOf,
} from "./shared-packages.js";

describe("REQ-DISC-09 shared packages", () => {
  test.each([
    ["react", true],
    ["react/jsx-runtime", true],
    ["ink", true],
    ["ink/build/render", true],
    ["@modular-cli/sdk", true],
    ["@modular-cli/sdk/testing", true],
    ["@modular-cli/tui-components", true],
    ["react-dom", false],
    ["reactive", false],
    ["@modular-cli/other", false],
    ["node:fs", false],
    ["./react", false],
  ])("%s -> %s", (specifier, expected) => {
    expect(isSharedSpecifier(specifier)).toBe(expected);
  });

  test("a custom shared list is honored", () => {
    expect(isSharedSpecifier("lodash/fp", ["lodash"])).toBe(true);
    expect(isSharedSpecifier("react", ["lodash"])).toBe(false);
  });

  test("directoryPrefix adds exactly one trailing slash", () => {
    expect(directoryPrefix("file:///a/b")).toBe("file:///a/b/");
    expect(directoryPrefix("file:///a/b/")).toBe("file:///a/b/");
  });

  test("only code under a guarded root is redirected", () => {
    const guarded = [
      directoryPrefix("file:///h/addons/generations/1"),
      directoryPrefix("file:///dev/mine"),
    ];
    expect(
      mustUseHostCopy(
        "react",
        "file:///h/addons/generations/1/node_modules/@a/x/index.js",
        guarded,
      ),
    ).toBe(true);
    expect(mustUseHostCopy("react", "file:///dev/mine/dist/index.js", guarded)).toBe(true);
    expect(mustUseHostCopy("react", "file:///dev/mine-other/index.js", guarded)).toBe(false);
    expect(mustUseHostCopy("react", "file:///host/node_modules/ink/index.js", guarded)).toBe(false);
    expect(mustUseHostCopy("react", undefined, guarded)).toBe(false);
    expect(mustUseHostCopy("lodash", "file:///dev/mine/index.js", guarded)).toBe(false);
  });

  test("packageRootOf is the directory of the package a node_modules URL belongs to", () => {
    expect(packageRootOf("file:///w/node_modules/.pnpm/a@1/node_modules/@m/agent/dist/i.js")).toBe(
      "file:///w/node_modules/.pnpm/a@1/node_modules/@m/agent/",
    );
    expect(packageRootOf("file:///w/node_modules/marked/lib/m.js")).toBe(
      "file:///w/node_modules/marked/",
    );
    expect(packageRootOf("file:///w/src/i.js")).toBeUndefined();
    expect(packageRootOf("node:fs")).toBeUndefined();
  });
});
