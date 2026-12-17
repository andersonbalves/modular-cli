import { describe, expect, test } from "vitest";
import { boot, type BootDeps, type BootInput } from "../src/application/boot/boot.flow.js";
import { testPolicy } from "../src/domain/policy/policy-fixtures.js";
import {
  memoryAddonHome,
  memoryHome,
  memoryImporter,
  paths,
  pkg,
  policySource,
} from "./support/memory-adapters.js";

const input = (over: Partial<BootInput> = {}): BootInput => ({
  cliVersion: "0.2.0",
  sdkVersion: "0.2.0",
  platform: "linux",
  devDirectories: [],
  rebuildCache: false,
  ...over,
});

const addonManifest = (directory: string, range: string | undefined) => ({
  [`${directory}/package.json`]: JSON.stringify({
    name: directory.split("/").pop(),
    ...(range === undefined ? {} : { peerDependencies: { "@modular-cli/sdk": range } }),
  }),
});

const setup = (files: Record<string, string>) => {
  const home = memoryHome({ files });
  const deps: BootDeps = {
    policySource: policySource(testPolicy),
    home,
    addonHome: memoryAddonHome([
      pkg("@a/outdated", { directory: "/g/@a/outdated" }),
      pkg("@a/compatible", { directory: "/g/@a/compatible" }),
      pkg("@a/unknown", { directory: "/g/@a/unknown" }),
    ]),
    importer: memoryImporter({}),
    builtinManifests: {},
  };
  return { deps, home };
};

const warningsOf = async (deps: BootDeps, over: Partial<BootInput> = {}) =>
  (await boot(deps, input(over)))
    ._unsafeUnwrap()
    .warnings.filter((warning) => warning.code === "ADDON_SDK_INCOMPATIBLE");

const baseFiles = {
  ...addonManifest("/g/@a/outdated", "^0.1.0"),
  ...addonManifest("/g/@a/compatible", "^0.2.0"),
  ...addonManifest("/g/@a/unknown", undefined),
};

describe("REQ-UPD-05 addon SDK compatibility on the first run of a version", () => {
  test("warns naming each incompatible addon and the update fix", async () => {
    const { deps } = setup(baseFiles);
    const warnings = await warningsOf(deps);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]?.message).toContain("@a/outdated");
    expect(warnings[0]?.message).toContain("addon update");
    expect(warnings[0]?.message).not.toContain("@a/compatible");
  });

  test("is silent on later runs of the same version", async () => {
    const { deps, home } = setup(baseFiles);
    await warningsOf(deps);
    expect(home.files[paths.cliVersionMarker]).toBe("0.2.0\n");
    expect(await warningsOf(deps)).toEqual([]);
  });

  test("checks again when the CLI version changes", async () => {
    const { deps, home } = setup({ ...baseFiles, [paths.cliVersionMarker]: "0.1.0\n" });
    expect(await warningsOf(deps)).toHaveLength(1);
    expect(home.files[paths.cliVersionMarker]).toBe("0.2.0\n");
  });

  test("a pending addon journal skips the check and leaves the marker unchanged", async () => {
    const { deps, home } = setup({ ...baseFiles, [`${paths.locksDir}/addons.journal`]: "{}" });
    expect(await warningsOf(deps)).toEqual([]);
    expect(home.files[paths.cliVersionMarker]).toBeUndefined();
  });
});
