import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

const root = join(import.meta.dirname, "..", "..");
const fixture = (path: string): string =>
  readFileSync(join(root, "test", "contract-smoke", "fixture", path), "utf8").trimEnd();
const readme = (pkg: string): string =>
  readFileSync(join(root, "packages", pkg, "README.md"), "utf8");

describe("README examples are the code the contract smoke compiles and tests", () => {
  test.each([
    ["sdk", "src/manifest.ts.fixture"],
    ["sdk", "src/greet.headless.ts.fixture"],
    ["sdk", "test/addon.test.tsx.fixture"],
    ["tui-components", "src/greet.tui.tsx.fixture"],
  ])("%s README contains %s verbatim", (pkg, file) => {
    expect(readme(pkg)).toContain(fixture(file));
  });
});
