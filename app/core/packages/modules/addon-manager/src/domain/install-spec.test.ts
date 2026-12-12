import { describe, expect, test } from "vitest";
import { parseInstallSpec } from "./install-spec.js";

describe("REQ-INST-01 install specs", () => {
  test.each([
    ["skills", "skills", "*"],
    ["@acme/skills", "@acme/skills", "*"],
    ["@acme/skills@^1.2.0", "@acme/skills", "^1.2.0"],
    ["skills@next", "skills", "next"],
    ["skills@>=1 <2", "skills", ">=1 <2"],
    ["@acme/addon.tgz@next", "@acme/addon.tgz", "next"],
  ])("parses %s", (input, name, selector) => {
    expect(parseInstallSpec(input)._unsafeUnwrap()).toEqual({ kind: "registry", name, selector });
  });

  test.each(["./addon.tgz", "/tmp/addon.tgz"])("accepts tarball %s", (input) => {
    expect(parseInstallSpec(input)._unsafeUnwrap()).toEqual({ kind: "tarball", path: input });
  });

  test.each([
    "",
    "./my-addon",
    "/tmp/addon",
    "https://example.com/a.tgz",
    "x@",
    "x@not a tag",
    "@scope",
    "x/y",
    "git@github.com:acme/addon.tgz",
    "./bad\0addon.tgz",
  ])("rejects %s before registry access", (input) => {
    const error = parseInstallSpec(input)._unsafeUnwrapErr();
    expect(error.category).toBe("VALIDATION");
    expect(error.code).toBe("INVALID_INSTALL_SPEC");
    expect(error.hint).toContain("MODULAR_CLI_DEV_ADDONS");
  });
});
