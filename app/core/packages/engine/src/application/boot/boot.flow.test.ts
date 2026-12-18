import { cliError, err, ok, okAsync } from "@modular-cli/sdk";
import { describe, expect, test, vi } from "vitest";
import { fakeHome, fakePaths } from "../../../test/support/fake-home.js";
import { testPolicy } from "../../domain/policy/policy-fixtures.js";
import { boot, type BootDeps, type BootInput } from "./boot.flow.js";

const input: BootInput = {
  cliVersion: "1.0.0",
  sdkVersion: "0.1.0",
  platform: "linux",
  devDirectories: [],
  rebuildCache: false,
};
const importManifest = vi.fn(() => okAsync<unknown>({}));
const read = vi.fn(() => okAsync({ packages: [], warnings: [] }));
const deps = (over: Partial<BootDeps> = {}): BootDeps => ({
  policySource: { load: () => ok(testPolicy) },
  home: fakeHome().home,
  addonHome: { read },
  importer: { importManifest },
  builtinManifests: {},
  ...over,
});

describe("REQ-DISC boot", () => {
  test("starts from an empty home with the default settings", async () => {
    const result = (await boot(deps(), input))._unsafeUnwrap();
    expect(result).toMatchObject({ cliVersion: "1.0.0", state: {}, installedViews: [] });
    expect(result.paths).toBe(fakePaths);
    expect(result).not.toHaveProperty("rawConfigText");
    expect(importManifest).not.toHaveBeenCalled();
  });

  test("warns about a pending journal and ignores the addon home meanwhile", async () => {
    const addonHome = {
      read: () =>
        okAsync({
          packages: [{ packageName: "p", version: "1.0.0", directory: "/d/p" }],
          warnings: [],
        }),
    };
    const settled = await boot(deps({ addonHome }), input);
    expect(settled._unsafeUnwrap().installedViews).toHaveLength(1);
    const { home } = fakeHome({ [`${fakePaths.locksDir}/addons.journal`]: "{}" });
    const result = (await boot(deps({ home, addonHome }), input))._unsafeUnwrap();
    expect(result.warnings.map((w) => w.code)).toContain("JOURNAL_PENDING_RECOVERY");
    expect(result.installedViews).toEqual([]);
  });

  test("imports development addons from their directories", async () => {
    await boot(deps(), { ...input, devDirectories: ["/dev/x"] });
    expect(importManifest).toHaveBeenCalledWith({ packageName: "x", directory: "/dev/x" });
  });

  test("tolerates unreadable files and fails on a bad policy or a throw", async () => {
    const tolerant = await boot(deps({ home: fakeHome({}, { failReads: true }).home }), input);
    expect(tolerant._unsafeUnwrap().warnings.map((w) => w.code)).toContain("FILE_UNREADABLE");
    const bad = await boot(deps({ policySource: { load: () => ok({}) } }), input);
    expect(bad._unsafeUnwrapErr().code).toBe("INVALID_POLICY");
    const unavailable = cliError.internal("E", "x");
    const failed = await boot(deps({ policySource: { load: () => err(unavailable) } }), input);
    expect(failed._unsafeUnwrapErr()).toBe(unavailable);
    const thrown = await boot(
      deps({
        addonHome: {
          read: () => {
            throw new Error("x");
          },
        },
      }),
      input,
    );
    expect(thrown._unsafeUnwrapErr().code).toBe("UNEXPECTED_FAILURE");
  });
});
