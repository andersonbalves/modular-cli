import { describe, expect, test } from "vitest";
import { parseInstallSpec } from "./install-spec.js";

describe("REQ-INST-01 engine parseInstallSpec", () => {
  test("parses registry specs, ranges, dist-tags, tarballs and rejects directories or URLs", () => {
    expect(parseInstallSpec("@acme/skills")._unsafeUnwrap()).toEqual({
      kind: "registry",
      name: "@acme/skills",
      selector: "*",
    });
    expect(parseInstallSpec("@acme/skills@^1.0.0")._unsafeUnwrap()).toEqual({
      kind: "registry",
      name: "@acme/skills",
      selector: "^1.0.0",
    });
    expect(parseInstallSpec("skills@beta")._unsafeUnwrap()).toEqual({
      kind: "registry",
      name: "skills",
      selector: "beta",
    });
    expect(parseInstallSpec("./dist/addon-1.0.0.tgz")._unsafeUnwrap()).toEqual({
      kind: "tarball",
      path: "./dist/addon-1.0.0.tgz",
    });

    for (const bad of [
      "",
      "./my-addon",
      "https://example.com/a.tgz",
      "file:./a.tgz",
      "git@host:repo",
      "BAD_NAME",
      "pkg@",
    ]) {
      expect(parseInstallSpec(bad)._unsafeUnwrapErr().code).toBe("INVALID_INSTALL_SPEC");
    }
  });
});
