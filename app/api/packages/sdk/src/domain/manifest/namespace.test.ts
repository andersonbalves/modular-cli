import { describe, expect, test } from "vitest";
import { checkNamespace, GOVERNED_GROUPS, RESERVED_ROOTS } from "./namespace.js";

describe("REQ-ADDON-07 namespace rule", () => {
  test("the exported lists", () => {
    expect(RESERVED_ROOTS).toEqual([
      "config",
      "addon",
      "self",
      "login",
      "logout",
      "auth",
      "help",
      "version",
    ]);
    expect(GOVERNED_GROUPS).toEqual(["install", "list", "init", "uninstall", "update"]);
  });

  test("reserved roots are rejected", () => {
    for (const root of RESERVED_ROOTS) {
      expect(checkNamespace([root, "x"], "skills")).toEqual({
        kind: "reserved",
        path: `${root} x`,
      });
    }
  });

  test("a root outside the prefix and the governed groups is rejected", () => {
    expect(checkNamespace(["deploy"], "skills")).toEqual({
      kind: "outside",
      path: "deploy",
      prefix: "skills",
    });
  });

  test("the prefix and governed groups with an owned noun are accepted", () => {
    expect(checkNamespace(["skills", "run"], "skills")).toBeUndefined();
    expect(checkNamespace(["list", "skills"], "skills")).toBeUndefined();
    expect(checkNamespace([], "skills")).toBeUndefined();
  });
});
