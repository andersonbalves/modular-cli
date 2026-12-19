import { describe, expect, test } from "vitest";
import type { CommandSource } from "../../domain/discovery/source.js";
import { listAddons } from "./list-addons.js";

const source = {
  packageName: "p",
  trustTier: "community",
  enabled: false,
  declared: {},
  effective: { auth: false, env: [], spawn: [] },
  cache: { status: "valid" },
} as unknown as CommandSource;

describe("REQ-MOD-03 installed addon views", () => {
  test("fills the defaults of a source without version or origin", () => {
    expect(listAddons([source])._unsafeUnwrap()).toEqual([
      {
        packageName: "p",
        version: "",
        origin: "registry",
        trustTier: "community",
        enabled: false,
        declared: {},
        granted: { env: [], spawn: [] },
        effective: { auth: false, env: [], spawn: [] },
        cache: { status: "valid" },
      },
    ]);
  });

  test("keeps version, origin, install source and grants", () => {
    const full = {
      ...source,
      version: "1.0.0",
      origin: "tarball",
      installSource: "/t.tgz",
      installedAt: "t",
      grantedEnv: ["X"],
    } as CommandSource;
    expect(listAddons([full])._unsafeUnwrap()[0]).toMatchObject({
      version: "1.0.0",
      origin: "tarball",
      source: "/t.tgz",
      installedAt: "t",
      granted: { env: ["X"] },
    });
  });
});
