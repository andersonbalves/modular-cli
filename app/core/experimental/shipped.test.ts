import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const core = join(import.meta.dirname, "..");
const read = (path: string): string => readFileSync(join(core, path), "utf8");
const packages = ["packages", "packages/modules"].flatMap((parent) =>
  readdirSync(join(core, parent), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== "modules")
    .map((entry) => `${parent}/${entry.name}`),
);
const manifests = packages.flatMap((dir) => {
  try {
    return [JSON.parse(read(`${dir}/package.json`)) as Record<string, unknown>];
  } catch {
    return [];
  }
});

describe("REQ-MCP-01 experimental entries do not ship", () => {
  test("the experimental project is private", () => {
    expect(JSON.parse(read("experimental/package.json"))).toMatchObject({ private: true });
  });

  test("no shipped package depends on it, on the MCP SDK or lists its files", () => {
    expect(manifests.length).toBeGreaterThan(3);
    for (const {
      name,
      dependencies,
      optionalDependencies,
      peerDependencies,
      bin,
      files,
    } of manifests) {
      const shipped = JSON.stringify([
        dependencies,
        optionalDependencies,
        peerDependencies,
        bin,
        files,
      ]);
      expect(shipped, String(name)).not.toMatch(/modelcontextprotocol|experimental/);
    }
  });
});
