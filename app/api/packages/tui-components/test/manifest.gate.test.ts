import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

type Manifest = {
  dependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};
const manifest = JSON.parse(
  readFileSync(join(import.meta.dirname, "..", "package.json"), "utf8"),
) as Manifest;

describe("REQ-TUI-01 single React and Ink instance", () => {
  test("react and ink are peers, never regular dependencies", () => {
    expect(Object.keys(manifest.dependencies ?? {})).not.toContain("react");
    expect(Object.keys(manifest.dependencies ?? {})).not.toContain("ink");
    expect(Object.keys(manifest.peerDependencies ?? {})).toEqual(
      expect.arrayContaining(["react", "ink"]),
    );
  });

  test("they are installed for development and tests only through devDependencies", () => {
    expect(Object.keys(manifest.devDependencies ?? {})).toEqual(
      expect.arrayContaining(["react", "ink"]),
    );
  });

  test("the runtime dependencies are the sdk, ui-core and the markdown and diff libraries", () => {
    expect(Object.keys(manifest.dependencies ?? {})).toEqual([
      "@modular-cli/sdk",
      "@modular-cli/ui-core",
      "diff",
      "marked",
    ]);
  });
});
