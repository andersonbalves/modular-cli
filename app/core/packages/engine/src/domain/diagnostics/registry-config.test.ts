import { describe, expect, test } from "vitest";
import {
  DEFAULT_REGISTRY_HOST,
  envRegistriesOf,
  globalNpmrcPath,
  registryConfigOf,
} from "./registry-config.js";

const env = (values: Record<string, string>, platform = "linux") => ({
  env: values,
  nodePath: "/opt/node/bin/node",
  platform,
});

describe("REQ-DIAG registry configuration", () => {
  test("finds the global npmrc: explicit, then prefix, then the Node location", () => {
    expect(globalNpmrcPath(env({ NPM_CONFIG_GLOBALCONFIG: "/x/npmrc" }), undefined)).toBe(
      "/x/npmrc",
    );
    expect(globalNpmrcPath(env({ npm_config_prefix: "/p" }), "prefix=/u")).toBe("/p/etc/npmrc");
    expect(globalNpmrcPath(env({}), "prefix = /u")).toBe("/u/etc/npmrc");
    expect(globalNpmrcPath(env({}), undefined)).toBe("/opt/node/etc/npmrc");
    expect(globalNpmrcPath({ ...env({}, "win32"), nodePath: "C:\\node\\node.exe" }, "")).toBe(
      "C:\\node\\etc\\npmrc",
    );
  });

  test("reads default and scoped registries from the environment", () => {
    expect(
      envRegistriesOf({ npm_config_registry: "https://r", "npm_config_@A:registry": "https://s" }),
    ).toEqual({ default: "https://r", "@a": "https://s" });
    expect(envRegistriesOf({ npm_config_registry: "" })).toEqual({});
  });

  test("merges files and environment and keeps only hosts", () => {
    const global = "registry=https://global.test/\n@b:registry=ftp://bad";
    const user = 'registry="https://u:secret@user.test/npm/?t=1"\n//x/:_authToken=abc';
    expect(registryConfigOf([global, user, undefined], { "@a": "http://localhost:1" })).toEqual({
      registries: [
        { scope: "@a", host: "localhost:1" },
        { scope: "default", host: "user.test" },
      ],
      invalid: true,
    });
    expect(registryConfigOf([], {})).toEqual({
      registries: [{ scope: "default", host: DEFAULT_REGISTRY_HOST }],
      invalid: false,
    });
  });
});
