import { describe, expect, test } from "vitest";
import { catalog, entry, hostCommands } from "./catalog-fixtures.ts";
import { decodeGrants } from "./grants.ts";
import { matches } from "./schema.ts";
import { decodeCall, REVIEWED_TOOLS, selectTools } from "./tools.ts";

const all = REVIEWED_TOOLS.map((tool) => tool.name);
const names = (commands: readonly unknown[], allowlist = all) =>
  selectTools(catalog(commands), allowlist).map((tool) => tool.name);

describe("REQ-MCP-01 explicit tool selection", () => {
  test("lists only the reviewed host queries", () => {
    expect(names(hostCommands())).toEqual(["self_commands", "self_describe"]);
  });

  test.each([
    ["a write command", entry(["self", "update"], { effects: "unknown", outputs: "unknown" })],
    ["another read-only host query", entry(["self", "doctor"], { outputs: "health-report" })],
    [
      "an addon command",
      entry(["demo", "go"], {
        origin: { kind: "installed", addonId: "demo", packageName: "@community/demo" },
      }),
    ],
  ])("never lists %s", (_label, command) => {
    expect(names([command])).toEqual([]);
  });

  test.each([
    ["an unknown effect", { effects: "unknown" }],
    ["no effect declaration", { effects: undefined }],
    ["an unknown output", { outputs: "unknown" }],
    ["a non-host origin", { origin: { kind: "installed", addonId: "self", packageName: "x" } }],
    ["no origin", { origin: undefined }],
  ])("drops a reviewed identity with %s", (_label, over) => {
    expect(names([entry(["self", "commands"], over)])).toEqual([]);
  });

  test("intersects with the granted names", () => {
    expect(names(hostCommands(), ["self_describe", "self_update"])).toEqual(["self_describe"]);
  });

  test("lists nothing for a value that is not a catalog", () => {
    expect(selectTools(undefined, all)).toEqual([]);
    expect(selectTools({ commands: "x" }, all)).toEqual([]);
  });
});

describe("REQ-MCP-02 input schema", () => {
  test("maps valid arguments to a typed host query", () => {
    expect(decodeCall("self_commands", undefined)).toEqual({
      kind: "call",
      query: { kind: "commands" },
    });
    expect(decodeCall("self_describe", { path: ["self", "doctor"] })).toEqual({
      kind: "call",
      query: { kind: "describe", path: ["self", "doctor"] },
    });
  });

  test.each([
    ["self_commands", { verbose: true }],
    ["self_commands", "--help"],
    ["self_describe", {}],
    ["self_describe", { path: [] }],
    ["self_describe", { path: "self doctor" }],
    ["self_describe", { path: ["--json"] }],
    ["self_describe", { path: ["self; rm -rf /"] }],
    ["self_describe", { path: ["self"], extra: 1 }],
  ])("refuses %s with %j", (name, args) => {
    expect(decodeCall(name, args)).toEqual({ kind: "invalid-arguments" });
  });

  test("an unreviewed name is unknown, not a command line", () => {
    expect(decodeCall("self_update", {})).toEqual({ kind: "unknown-tool" });
    expect(decodeCall("__proto__", {})).toEqual({ kind: "unknown-tool" });
  });

  test("output schemas refuse extra fields", () => {
    const [list] = selectTools(catalog(), all);
    expect(matches(list!.outputSchema, catalog())).toBe(true);
    expect(matches(list!.outputSchema, { ...catalog(), env: { HOME: "/x" } })).toBe(false);
    expect(matches(list!.outputSchema, catalog([entry(["a"], { token: "t" })]))).toBe(false);
  });
});

describe("REQ-MCP-02 grants", () => {
  test("reads the granted tool names", () => {
    expect(decodeGrants('{"version":1,"tools":["self_commands"]}')).toEqual(["self_commands"]);
  });

  test.each([
    undefined,
    "",
    "not json",
    "[]",
    '{"version":2,"tools":[]}',
    '{"version":1,"tools":"self_commands"}',
    '{"version":1,"tools":[1]}',
    '{"version":1,"tools":[],"extra":true}',
  ])("grants nothing for %j", (text) => {
    expect(decodeGrants(text)).toEqual([]);
  });
});
