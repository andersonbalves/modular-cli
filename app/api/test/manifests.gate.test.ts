import { execFileSync } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const projectRoot = join(import.meta.dirname, "..");
const expectedNames = ["@modular-cli/sdk", "@modular-cli/tui-components", "@modular-cli/ui-core"];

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

  test("REQ-DEV-03 ui-core is published before the packages that depend on it", () => {
    // publish-dev runs `pnpm -r publish`, which walks the workspace in this same dependency order.
    const order = execFileSync(
      "pnpm",
      [
        "-r",
        "--workspace-concurrency=1",
        "--reporter=silent",
        "exec",
        "node",
        "-p",
        "require('./package.json').name",
      ],
      { cwd: projectRoot, encoding: "utf8" },
    )
      .trim()
      .split("\n");
    expect(order.indexOf("@modular-cli/ui-core")).toBeLessThan(order.indexOf("@modular-cli/sdk"));
    expect(order.indexOf("@modular-cli/sdk")).toBeLessThan(
      order.indexOf("@modular-cli/tui-components"),
    );
  });

  test("REQ-AGENT-15 no public API package depends on the ACP SDK or carries the agent client", () => {
    for (const manifest of readManifests()) {
      expect(Object.keys(manifest.dependencies ?? {})).not.toContain("@agentclientprotocol/sdk");
      expect(manifest.name).not.toBe("@modular-cli/agent-client");
    }
  });
});
