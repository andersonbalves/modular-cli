import { join } from "node:path";
import { describe, expect, test } from "vitest";
import {
  directoriesToEnsure,
  homePathsOf,
  resolveHomePaths,
  resolveHomeRoot,
} from "./cli-home-layout.js";

const base = { cwd: "/work/repo", userHome: "/home/ana" };

describe("REQ-HOME-01 resolveHomeRoot", () => {
  test("defaults to ~/.modular-cli", () => {
    expect(resolveHomeRoot({ ...base, envHome: undefined })).toBe(
      join("/home/ana", ".modular-cli"),
    );
    expect(resolveHomeRoot({ ...base, envHome: "  " })).toBe(join("/home/ana", ".modular-cli"));
  });

  test("resolves a relative MODULAR_CLI_HOME from the current directory", () => {
    expect(resolveHomeRoot({ ...base, envHome: "./.user/.modular-cli" })).toBe(
      join("/work/repo", ".user", ".modular-cli"),
    );
  });

  test("keeps an absolute MODULAR_CLI_HOME", () => {
    expect(resolveHomeRoot({ ...base, envHome: "/srv/cli" })).toBe("/srv/cli");
  });
});

describe("REQ-HOME-02 layout", () => {
  const paths = resolveHomePaths({ ...base, envHome: "/h" });

  test("places every file under the root", () => {
    expect(paths).toEqual({
      root: "/h",
      configFile: "/h/config.yaml",
      stateDir: "/h/state",
      addonsStateFile: "/h/state/addons.json",
      cliVersionMarker: "/h/state/checked-cli-version",
      secretsFile: "/h/state/secrets.json",
      addonsDir: "/h/addons",
      currentPointer: "/h/addons/current",
      generationsDir: "/h/addons/generations",
      manifestCache: "/h/addons/manifest-cache.json",
      authDir: "/h/auth",
      locksDir: "/h/locks",
      outboxDir: "/h/outbox",
    });
    expect(homePathsOf("/h")).toEqual(paths);
  });

  test("ensures directories but never config.yaml", () => {
    const dirs = directoriesToEnsure(paths);
    expect(dirs).toEqual(["/h", "/h/state", "/h/addons", "/h/auth", "/h/locks", "/h/outbox"]);
    expect(dirs).not.toContain(paths.configFile);
  });
});
