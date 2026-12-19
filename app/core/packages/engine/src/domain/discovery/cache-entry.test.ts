import type { AddonManifest } from "@modular-cli/sdk";
import { describe, expect, test } from "vitest";
import {
  decodeBuiltinManifests,
  decodeCache,
  encodeCache,
  entryOfOutcome,
  keyOf,
  sameKey,
  secretFlagsOf,
  toManifestData,
  type ManifestCache,
} from "./cache-entry.js";

const loadHeadless = () => Promise.reject(new Error("never"));
const manifest: AddonManifest = {
  id: "a",
  name: "A",
  version: "1.0.0",
  apiVersion: 1,
  description: "d",
  permissions: { auth: true, env: ["HOME"], spawn: ["devin"] },
  configFields: [{ key: "token", description: "t", type: "string" }],
  commands: [{ path: ["a"], summary: "s", loadHeadless }],
};
const pkg = { packageName: "p", version: "1.0.0", integrity: "sha", directory: "/d" };
const raw = { configFields: [{ key: "token", secret: true }, null, { secret: true }] };

describe("REQ-DISC-02/04 manifest cache entries", () => {
  test("keys identify a build", () => {
    expect(keyOf(pkg)).toEqual({ version: "1.0.0", integrity: "sha" });
    expect(sameKey(keyOf(pkg), keyOf(pkg))).toBe(true);
    expect(sameKey(keyOf(pkg), { version: "1.0.0" })).toBe(false);
  });

  test("keeps data only and restores secret flags from the raw manifest", () => {
    expect([...secretFlagsOf(raw)]).toEqual(["token"]);
    expect(secretFlagsOf(undefined).size).toBe(0);
    const data = toManifestData(manifest, raw);
    expect(data.commands).toEqual([{ path: ["a"], summary: "s", args: [], options: [] }]);
    expect(data.configFields[0]?.secret).toBe(true);
    expect(data.permissions).toEqual({ auth: true, env: ["HOME"], spawn: ["devin"] });
  });

  test("REQ-CMD-03 a view-only command is flagged as interactive in the data", () => {
    const viewOnly = {
      ...manifest,
      commands: [{ path: ["v"], summary: "s", loadTui: async () => ({}) }],
    } as never;
    expect(toManifestData(viewOnly).commands[0]).toMatchObject({ path: ["v"], viewOnly: true });
    expect(toManifestData(manifest).commands[0]).not.toHaveProperty("viewOnly");
  });

  test("an outcome becomes a valid or invalid entry", () => {
    expect(entryOfOutcome(keyOf(pkg), { manifest }).status).toBe("valid");
    const error = { code: "INVALID_MANIFEST" } as never;
    expect(entryOfOutcome(keyOf(pkg), { error })).toEqual({
      key: keyOf(pkg),
      status: "invalid",
      error: "INVALID_MANIFEST",
    });
  });

  test("encodes and decodes a cache; any structural problem is corrupt", () => {
    const cache: ManifestCache = {
      schemaVersion: 1,
      cliVersion: "1.0.0",
      entries: { p: entryOfOutcome(keyOf(pkg), { manifest }) },
    };
    expect(decodeCache(encodeCache(cache))).toEqual({ kind: "ok", cache });
    expect(decodeCache(undefined)).toEqual({ kind: "absent" });
    for (const text of [
      "{",
      "[]",
      '{"schemaVersion":2}',
      JSON.stringify({ ...cache, entries: { p: {} } }),
    ]) {
      expect(decodeCache(text)).toEqual({ kind: "corrupt" });
    }
  });

  test("decodes built-in manifests or nothing", () => {
    const data = toManifestData(manifest);
    expect(decodeBuiltinManifests(JSON.stringify({ p: data }))).toEqual({ p: data });
    expect(decodeBuiltinManifests('{"p":{}}')).toBeUndefined();
    expect(decodeBuiltinManifests("{")).toBeUndefined();
  });
});
