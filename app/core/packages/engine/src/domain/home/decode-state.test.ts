import { describe, expect, test } from "vitest";
import { decodeState, encodeState } from "./decode-state.js";

const FILE = "/h/state/addons.json";
const entry = {
  enabled: true,
  origin: "registry",
  source: "@acme/skills@1.0.0",
  selector: "^1.0.0",
  installedAt: "2026-12-11T10:00:00.000Z",
  grants: { env: ["TOKEN"], spawn: [] },
};
const doc = (addons: unknown, schemaVersion: unknown = 1): string =>
  JSON.stringify({ schemaVersion, addons });

describe("REQ-HOME-04 decodeState", () => {
  test("defaults a legacy registry selector with a warning and preserves explicit selectors", () => {
    const { selector: _selector, ...legacy } = entry;
    const decoded = decodeState(doc({ old: legacy, tagged: { ...entry, selector: "next" } }), FILE);
    expect(decoded.entries["old"]?.selector).toBe("*");
    expect(decoded.entries["tagged"]?.selector).toBe("next");
    expect(decoded.warnings.map((item) => item.code)).toContain("STATE_SELECTOR_MISSING");
  });

  test("retains selectors across state encoding and decoding", () => {
    const entries = decodeState(doc({ p: { ...entry, selector: "next" } }), FILE).entries;
    expect(decodeState(encodeState(entries), FILE).entries["p"]?.selector).toBe("next");
  });
  test("an absent file has no entries and no warnings", () => {
    expect(decodeState(undefined, FILE)).toEqual({ entries: {}, warnings: [] });
  });

  test("decodes valid entries", () => {
    const decoded = decodeState(
      doc({ "@acme/skills": entry, "@acme/x": { ...entry, source: undefined } }),
      FILE,
    );
    expect(decoded.warnings).toEqual([]);
    expect(decoded.entries["@acme/skills"]).toEqual(entry);
    expect(decoded.entries["@acme/x"]!.source).toBeUndefined();
  });

  test("an old state file without grants.spawn decodes it as no grant", () => {
    const old = { ...entry, grants: { env: ["TOKEN"] } };
    expect(decodeState(doc({ p: old }), FILE).entries["p"]!.grants).toEqual({
      env: ["TOKEN"],
      spawn: [],
    });
  });

  test("grants.spawn is read", () => {
    const next = { ...entry, grants: { env: [], spawn: ["devin"] } };
    expect(decodeState(doc({ p: next }), FILE).entries["p"]!.grants.spawn).toEqual(["devin"]);
  });

  test("defaults missing grants and an absent addons map", () => {
    const { grants: _grants, ...withoutGrants } = entry;
    expect(decodeState(doc({ p: withoutGrants }), FILE).entries["p"]!.grants).toEqual({
      env: [],
      spawn: [],
    });
    expect(decodeState(JSON.stringify({ schemaVersion: 1 }), FILE)).toEqual({
      entries: {},
      warnings: [],
    });
  });

  test("ignores an auth grant: it is never accepted", () => {
    const decoded = decodeState(doc({ p: { ...entry, grants: { env: [], auth: true } } }), FILE);
    expect(decoded.entries["p"]!.grants).toEqual({ env: [], spawn: [] });
  });

  test("ignores an invalid entry with a warning naming the package, keeping the others", () => {
    const decoded = decodeState(doc({ bad: { ...entry, enabled: "yes" }, good: entry }), FILE);
    expect(Object.keys(decoded.entries)).toEqual(["good"]);
    expect(decoded.warnings).toHaveLength(1);
    expect(decoded.warnings[0]!.message).toContain("bad");
  });

  test.each([
    ["not an object", 3],
    ["unknown origin", { ...entry, origin: "cloud" }],
    ["bad installedAt", { ...entry, installedAt: 1 }],
    ["bad source", { ...entry, source: 1 }],
    ["bad grants", { ...entry, grants: 1 }],
    ["bad env grant", { ...entry, grants: { env: ["not valid"] } }],
    ["bad spawn grant", { ...entry, grants: { spawn: ["../bin/sh"] } }],
  ])("rejects an entry with %s", (_name, value) => {
    const decoded = decodeState(doc({ p: value }), FILE);
    expect(decoded.entries).toEqual({});
    expect(decoded.warnings[0]!.code).toBe("STATE_INVALID_ENTRY");
  });

  test("a newer schemaVersion yields no entries and one warning", () => {
    const decoded = decodeState(doc({ p: entry }, 2), FILE);
    expect(decoded.entries).toEqual({});
    expect(decoded.warnings.map((w) => w.code)).toEqual(["STATE_NEWER_SCHEMA"]);
  });

  test.each([
    ["invalid JSON", "{"],
    ["no schemaVersion", "{}"],
    ["non-numeric schemaVersion", doc({}, "1")],
    ["addons not an object", doc([])],
  ])("warns for %s", (_name, text) => {
    const decoded = decodeState(text, FILE);
    expect(decoded.entries).toEqual({});
    expect(decoded.warnings.map((w) => w.code)).toEqual(["STATE_UNPARSEABLE"]);
  });
});
