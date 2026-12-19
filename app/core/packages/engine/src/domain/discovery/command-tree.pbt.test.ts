import fc from "fast-check";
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
  test("each path is registered once and the earliest source wins (property)", () => {
    const path = fc.constantFrom(["a"], ["a", "b"], ["c"], ["a", "c"]);
    fc.assert(
      fc.property(
        fc.array(fc.array(path, { maxLength: 3 }), { minLength: 1, maxLength: 4 }),
        (lists) => {
          const sources = lists.map((paths, index) =>
            source(
              `@p/${index}`,
              `p${index}`,
              paths.filter((p, i) => paths.findIndex((q) => q.join() === p.join()) === i),
            ),
          );
          const tree = buildCommandTree(sources);
          const expected = new Map<string, string>();
          for (const s of sources)
            for (const c of s.manifest.commands)
              if (!expected.has(c.path.join(" "))) expected.set(c.path.join(" "), s.packageName);
          for (const [joined, winner] of expected) {
            expect(findNode(tree.root, joined.split(" "))!.command!.source.packageName).toBe(
              winner,
            );
          }
        },
      ),
    );
  });
});
