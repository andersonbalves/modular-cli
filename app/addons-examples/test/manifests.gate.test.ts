import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const projectRoot = join(import.meta.dirname, "..");
const expectedNames = [
  "@modular-cli/acp-kit",
  "@modular-cli/addon-devin",
  "@modular-cli/addon-hello",
  "@modular-cli/addon-showcase",
  "@modular-cli/addon-skills",
];

type Manifest = {
  name?: string;
  version?: string;
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

const readManifests = (): Manifest[] =>
  globSync("packages/**/package.json", { cwd: projectRoot })
    .filter((path) => !path.includes("node_modules"))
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

  test("REQ-AGENT-15 the ACP kit takes sdk, tui-components, react and ink from the Host", () => {
    const kit = readManifests().find((manifest) => manifest.name === "@modular-cli/acp-kit");
    expect(Object.keys(kit?.peerDependencies ?? {}).toSorted()).toEqual([
      "@modular-cli/sdk",
      "@modular-cli/tui-components",
      "ink",
      "react",
    ]);
    expect(Object.keys(kit?.dependencies ?? {})).toContain("@agentclientprotocol/sdk");
    const devin = readManifests().find((manifest) => manifest.name === "@modular-cli/addon-devin");
    expect(Object.keys(devin?.dependencies ?? {})).toEqual(["@modular-cli/acp-kit"]);
  });
});
