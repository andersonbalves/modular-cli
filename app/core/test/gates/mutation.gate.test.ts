import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { clearScratch, projectRoot, readStaged, runNode, stageFile } from "./support.ts";

// REQ-GATE-16: the bounded mutation pilot, run through the real script.

const NS = "mutation";
beforeAll(() => clearScratch(NS));
afterAll(() => clearScratch(NS));

const SRC = "packages/engine/src/domain";

type Outcome = { status: string; line: number; description: string };
type Report = {
  complete: boolean;
  counts: Record<string, number>;
  mutants: Outcome[];
  elapsedMs: number;
  scope: { target: string; tests: string[]; vitest: string };
};

const run = (id: string, rule: string, assertion: string, args: string[] = []) => {
  stageFile(`${NS}/${id}/packages/engine/package.json`, '{"name":"@modular-cli/engine"}');
  stageFile(`${NS}/${id}/${SRC}/rule.ts`, rule);
  stageFile(
    `${NS}/${id}/${SRC}/rule.test.ts`,
    `import { expect, test } from "vitest";\nimport { rule } from "./rule.js";\ntest("rule", () => {\n${assertion}\n});\n`,
  );
  const report = stageFile(`${NS}/${id}/report.json`, "");
  const result = runNode([
    "scripts/mutation.ts",
    "--root",
    join(projectRoot, "test/gates/.scratch", NS, id),
    "--target",
    `${SRC}/rule.ts`,
    "--test",
    `${SRC}/rule.test.ts`,
    "--json",
    join(projectRoot, report),
    ...args,
  ]);
  const text = readStaged(report);
  return { ...result, report: (text === "" ? undefined : JSON.parse(text)) as Report };
};

describe("REQ-GATE-16 domain mutation pilot", () => {
  test("separates a killed mutant from a survivor and from an uncovered one", () => {
    const { status, report, output } = run(
      "outcomes",
      [
        "export const rule = (age: number): string => {",
        '  if (age > 200) return age === 999 ? "x" : "y";',
        '  return age >= 18 ? "adult" : "minor";',
        "};",
        "",
      ].join("\n"),
      '  expect(rule(30)).toBe("adult");\n  expect(rule(5)).toBe("minor");',
    );
    expect(status, output).toBe(0);
    expect(report.complete).toBe(true);
    const of = (line: number, description: string) =>
      report.mutants.find((m) => m.line === line && m.description === description)?.status;
    expect(of(3, ">= → >")).toBe("survived");
    expect(of(3, "condition → false")).toBe("killed");
    expect(of(2, "=== → !==")).toBe("uncovered");
    expect(report.scope).toMatchObject({ target: `${SRC}/rule.ts`, vitest: "5.1.2" });
    expect(report.elapsedMs).toBeGreaterThan(0);
    expect(output).toContain(`survived ${SRC}/rule.ts:3 >= → >`);
  }, 60_000);

  test("a mutant that never ends is reported as a timeout", () => {
    const { report } = run(
      "timeout",
      "export const rule = (): number => {\n  let done = false;\n  while (!done) done = true;\n  return 1;\n};\n",
      "  expect(rule()).toBe(1);",
      ["--timeout", "4000"],
    );
    expect(report.counts["timeout"]).toBeGreaterThan(0);
    expect(report.complete).toBe(true);
  }, 60_000);

  test("a crashed run is incomplete, fails and reports no outcome counts", () => {
    const { status, report, output } = run(
      "crash",
      "export const rule = (value: number): boolean => value === 1;\n",
      '  if (!rule(1)) process.kill(process.ppid, "SIGKILL");',
    );
    expect(status).toBe(1);
    expect(report.complete).toBe(false);
    expect(report.counts).toEqual({});
    expect(output).toContain("mutation: incomplete");
  }, 60_000);

  test("a failing unmutated suite never yields a result", () => {
    const { status, report } = run(
      "red",
      "export const rule = (): number => 1;\n",
      "  expect(rule()).toBe(2);",
    );
    expect(status).toBe(1);
    expect(report.complete).toBe(false);
  }, 60_000);
});
