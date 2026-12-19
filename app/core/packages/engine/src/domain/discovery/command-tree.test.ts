import { describe, expect, test } from "vitest";
import type { ManifestData } from "./cache-entry.js";
import { buildCommandTree, findNode } from "./command-tree.js";
import type { CommandSource } from "./source.js";

const source = (
  packageName: string,
  addonId: string,
  paths: readonly (readonly string[])[],
): CommandSource => {
  const manifest: ManifestData = {
    id: addonId,
    apiVersion: 1,
    description: addonId,
    commands: paths.map((path) => ({ path, summary: path.join(" "), args: [], options: [] })),
    permissions: {},
    configFields: [],
  };
  return {
    kind: "installed",
    packageName,
    addonId,
    origin: "registry",
    trustTier: "official",
    declared: {},
    effective: { auth: false, env: [], spawn: [] },
    aboveCeiling: [],
    manifest,
    enabled: true,
    cache: { status: "valid" },
  };
};

describe("REQ-CMD-01 buildCommandTree", () => {
  test("nested paths create shared groups", () => {
    const tree = buildCommandTree([
      source("@a/skills", "skills", [
        ["skills", "list"],
        ["skills", "show"],
      ]),
      source("@a/other", "other", [["skills", "extra"]]),
    ]);
    expect(tree.warnings).toEqual([]);
    expect(tree.root.map((n) => n.segment)).toEqual(["skills"]);
    expect(findNode(tree.root, ["skills"])!.children.map((n) => n.segment)).toEqual([
      "list",
      "show",
      "extra",
    ]);
    expect(findNode(tree.root, ["skills"])!.command).toBeUndefined();
    expect(findNode(tree.root, ["skills", "list"])!.command!.source.packageName).toBe("@a/skills");
  });

  test("a path conflict registers only the first and warns naming both packages", () => {
    const tree = buildCommandTree([
      source("@a/one", "one", [["list", "skills"]]),
      source("@a/two", "two", [["list", "skills"]]),
    ]);
    expect(findNode(tree.root, ["list", "skills"])!.command!.source.packageName).toBe("@a/one");
    expect(tree.warnings).toHaveLength(1);
    const message = tree.warnings[0]!.message;
    expect(message).toContain("@a/one");
    expect(message).toContain("@a/two");
    expect(message).toContain("list skills");
  });

  test("a node can be a command and a group", () => {
    const tree = buildCommandTree([source("@a/x", "x", [["x"], ["x", "sub"]])]);
    const node = findNode(tree.root, ["x"])!;
    expect(node.command).toBeDefined();
    expect(node.children.map((n) => n.segment)).toEqual(["sub"]);
  });

  test("findNode returns undefined for unknown paths", () => {
    const tree = buildCommandTree([source("@a/x", "x", [["x", "a"]])]);
    expect(findNode(tree.root, ["nope"])).toBeUndefined();
    expect(findNode(tree.root, ["x", "nope"])).toBeUndefined();
    expect(findNode(tree.root, [])).toBeUndefined();
  });

  test("a command with an empty path is ignored", () => {
    expect(buildCommandTree([source("@a/x", "x", [[]])]).root).toEqual([]);
  });
});
