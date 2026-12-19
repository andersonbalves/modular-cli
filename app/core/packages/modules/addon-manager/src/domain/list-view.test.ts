import type { InstalledAddonView, PolicyView } from "@modular-cli/module-api";
import { describe, expect, test } from "vitest";
import { buildAddonListEntries, toAddonListJson, toAddonListTable } from "./list-view.js";

const ceiling = { auth: false, env: [] };
const policy = {
  modules: [{ packageName: "mod", ceiling: { auth: true, env: ["A"], spawn: [] } }],
  catalog: [
    { packageName: "mod", builtin: true, ceiling },
    { packageName: "built", builtin: true, ceiling },
    { packageName: "remote", builtin: false, ceiling },
  ],
} as unknown as PolicyView;
const installed = (over: Record<string, unknown>): InstalledAddonView =>
  ({
    packageName: "p",
    version: "",
    trustTier: "community",
    origin: "registry",
    enabled: false,
    effective: ceiling,
    cache: { status: "invalid", errorCode: "E" },
    ...over,
  }) as unknown as InstalledAddonView;

describe("REQ-ADM-01 addon list view", () => {
  test("merges modules, built-ins and installed addons without repeating", () => {
    const rows = buildAddonListEntries(policy, [
      installed({}),
      installed({ packageName: "built" }),
    ]);
    expect(rows.map((r) => r.packageName)).toEqual(["mod", "built", "p"]);
    expect(rows[0]?.permissions).toBe("auth env:A");
    expect(rows[2]).toMatchObject({
      version: "-",
      origin: "registry",
      permissions: "nenhuma",
      status: "invalid (E)",
    });
    const sourced = installed({ source: "x.tgz", cache: { status: "valid" } });
    expect(buildAddonListEntries(policy, [sourced])[2]).toMatchObject({
      origin: "registry (x.tgz)",
      status: "valid",
    });
  });

  test("renders booleans for people in the table and as booleans in JSON", () => {
    const rows = buildAddonListEntries(policy, [installed({})]);
    expect(toAddonListTable(rows).rows.map((r) => r["enabled"])).toEqual(["sim", "sim", "não"]);
    expect(toAddonListJson(rows)).toEqual(rows);
  });
});
