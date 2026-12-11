import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { clearScratch, projectRoot, runBin, stageFile, type GateResult } from "./support.ts";

const NS = "coverage";
beforeAll(() => clearScratch(NS));
afterAll(() => clearScratch(NS));

/** A module with `covered` statements the test executes and `uncovered` ones it never runs. */
const moduleSource = (covered: number, uncovered: number): string => {
  const lines = (count: number): string =>
    Array.from({ length: count }, () => "  n += 1;").join("\n");
  return [
    "export const covered = (): number => {",
    "  let n = 0;",
    lines(covered),
    "  return n;",
    "};",
    "export const uncovered = (): number => {",
    "  let n = 0;",
    lines(uncovered),
    "  return n;",
    "};",
    "",
  ].join("\n");
};

const testSource = (importPath: string): string =>
  `import { expect, test } from "vitest";\nimport { covered } from "${importPath}";\ntest("covered runs", () => expect(covered()).toBeGreaterThan(0));\n`;

type SourceFile = { path: string; covered: number; uncovered: number };

/** Writes a scratch project with the given source files and runs the real coverage policy over it. */
const runCoverage = (name: string, files: SourceFile[]): GateResult => {
  const root = `${NS}/${name}`;
  stageFile(
    `${root}/vitest.config.ts`,
    [
      'import { defineConfig } from "vitest/config";',
      `import { coverage } from ${JSON.stringify(join(projectRoot, "vitest.coverage.ts"))};`,
      "export default defineConfig({ test: { passWithNoTests: true, coverage } });",
      "",
    ].join("\n"),
  );
  for (const file of files) {
    stageFile(`${root}/${file.path}`, moduleSource(file.covered, file.uncovered));
    const base = file.path.split("/").pop()!.replace(/\.ts$/, "");
    stageFile(`${root}/${file.path.replace(/\.ts$/, ".test.ts")}`, testSource(`./${base}.ts`));
  }
  return runBin("vitest", [
    "run",
    "--coverage",
    "--root",
    join(projectRoot, "test/gates/.scratch", root),
  ]);
};

const measuredFor = (output: string, threshold: string): number => {
  const match = output.match(
    new RegExp(
      `Coverage for lines \\((\\d+(?:\\.\\d+)?)%\\) does not meet .*${threshold}.* threshold \\(`,
    ),
  );
  expect(match, `no threshold failure for ${threshold} in:\n${output}`).not.toBeNull();
  return Number(match![1]);
};

describe("quality gates: coverage thresholds", () => {
  test("REQ-GATE-04 domain coverage below 95% fails showing the measured value and the threshold", () => {
    const result = runCoverage("domain-below", [
      { path: "packages/p/src/domain/rules.ts", covered: 30, uncovered: 3 },
      { path: "packages/p/src/application/use-case.ts", covered: 200, uncovered: 0 },
    ]);
    expect(result.status).not.toBe(0);
    expect(measuredFor(result.output, "domain")).toBeLessThan(95);
    expect(result.output).toContain("(95%)");
  });

  test("REQ-GATE-04 *.state.ts coverage below 95% fails showing the measured value and the threshold", () => {
    const result = runCoverage("state-below", [
      { path: "packages/p/src/tui/menu.state.ts", covered: 30, uncovered: 3 },
      { path: "packages/p/src/application/use-case.ts", covered: 200, uncovered: 0 },
    ]);
    expect(result.status).not.toBe(0);
    expect(measuredFor(result.output, "state")).toBeLessThan(95);
    expect(result.output).toContain("(95%)");
  });

  test("REQ-GATE-04 global coverage below 90% fails showing the measured value and the threshold", () => {
    const result = runCoverage("global-below", [
      { path: "packages/p/src/domain/rules.ts", covered: 60, uncovered: 0 },
      { path: "packages/p/src/application/use-case.ts", covered: 10, uncovered: 30 },
    ]);
    expect(result.status).not.toBe(0);
    expect(result.output).toMatch(
      /Coverage for lines \(\d+(\.\d+)?%\) does not meet global threshold \(90%\)/,
    );
  });

  test("REQ-GATE-04 coverage at or above every threshold passes", () => {
    const result = runCoverage("all-above", [
      { path: "packages/p/src/domain/rules.ts", covered: 60, uncovered: 0 },
      { path: "packages/p/src/application/use-case.ts", covered: 60, uncovered: 0 },
    ]);
    expect(result.output).not.toContain("does not meet");
    expect(result.status).toBe(0);
  });

  test("REQ-GATE-04 a project without source files passes", () => {
    const result = runCoverage("empty", []);
    expect(result.output).not.toContain("does not meet");
    expect(result.status).toBe(0);
  });
});
