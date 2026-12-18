import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const projectRoot = join(import.meta.dirname, "..");
const expectedNames = [
  "@modular-cli/addon-manager",
  "@modular-cli/auth-manager",
  "@modular-cli/cli",
  "@modular-cli/config-manager",
  "@modular-cli/engine",
  "@modular-cli/module-api",
  "@modular-cli/self-manager",
];

type Manifest = { name?: string; version?: string };

const readManifests = (): Manifest[] =>
  ["packages/*/package.json", "packages/modules/*/package.json"]
    .flatMap((pattern) => globSync(pattern, { cwd: projectRoot }))
    .map((path) => JSON.parse(readFileSync(join(projectRoot, path), "utf8")) as Manifest);

describe("package manifests", () => {
  test("REQ-DEV-03 package names match the package boundary ADR", () => {
    const names = readManifests().map((manifest) => manifest.name);
    expect(names.toSorted()).toEqual(expectedNames.toSorted());
  });

  test("REQ-DEV-03 every package is in the @modular-cli scope and starts at 0.1.0", () => {
    for (const manifest of readManifests()) {
      expect(manifest.name).toMatch(/^@modular-cli\/[a-z][a-z0-9-]*$/);
      expect(manifest.version).toBe("0.1.0");
    }
  });
});
