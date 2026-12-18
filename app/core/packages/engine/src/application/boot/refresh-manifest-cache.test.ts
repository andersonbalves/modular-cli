import { cliError, errAsync, okAsync } from "@modular-cli/sdk";
import { describe, expect, test, vi } from "vitest";
import { fakeHome, fakePaths } from "../../../test/support/fake-home.js";
import { refreshManifestCache } from "./refresh-manifest-cache.js";

const pkg = { packageName: "p", version: "1.0.0", directory: "/d/p" };
const manifest = {
  id: "p",
  name: "P",
  version: "1.0.0",
  apiVersion: 1,
  description: "d",
  commands: [{ path: ["p"], summary: "s", loadHeadless: () => Promise.reject(new Error()) }],
};
const input = { installed: [pkg], cacheText: undefined, cliVersion: "1", force: false };

describe("REQ-DISC-03/04/05 manifest cache refresh", () => {
  test("imports stale packages, writes the cache and then reuses it", async () => {
    const { home, files } = fakeHome();
    const importManifest = vi.fn(() => okAsync<unknown>(manifest));
    const deps = { home, importer: { importManifest } };
    const first = (await refreshManifestCache(deps, input))._unsafeUnwrap();
    expect(first.entries["p"]?.status).toBe("valid");
    const cacheText = files.get(fakePaths.manifestCache)!;
    await refreshManifestCache(deps, { ...input, cacheText });
    expect(importManifest).toHaveBeenCalledOnce();
  });

  test("records an import failure as an invalid entry", async () => {
    const importManifest = () => errAsync(cliError.internal("ADDON_LOAD_FAILED", "x"));
    const deps = { home: fakeHome().home, importer: { importManifest } };
    const result = (await refreshManifestCache(deps, input))._unsafeUnwrap();
    expect(result.entries["p"]).toMatchObject({ status: "invalid", error: "ADDON_LOAD_FAILED" });
  });

  test("warns about a corrupt cache and an unwritable file", async () => {
    const deps = {
      home: fakeHome({}, { failWrites: true }).home,
      importer: { importManifest: () => okAsync<unknown>(manifest) },
    };
    const result = (await refreshManifestCache(deps, { ...input, cacheText: "{" }))._unsafeUnwrap();
    expect(result.warnings.map((w) => w.code)).toEqual(["CACHE_REBUILT", "CACHE_WRITE_FAILED"]);
  });
});
