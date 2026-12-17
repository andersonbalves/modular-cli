import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { clearScratch, formatCheck, lint, stageFixture, typecheck } from "./support.ts";

beforeAll(() => clearScratch("gates"));
afterAll(() => clearScratch("gates"));

describe("quality gates: formatting and linting", () => {
  test("REQ-GATE-01 format:check fails on an unformatted file and names it", () => {
    const file = stageFixture("unformatted.ts", "gates/format/unformatted.ts");
    const result = formatCheck(file);
    expect(result.status).not.toBe(0);
    expect(result.output).toContain(file);
  });

  test("REQ-GATE-01 lint fails on a lint error and names the file and the rule", () => {
    const file = stageFixture("lint-error.ts", "gates/lint/lint-error.ts");
    const result = lint(file);
    expect(result.status).not.toBe(0);
    expect(result.output).toContain(file);
    expect(result.output).toContain("no-debugger");
  });

  test("REQ-GATE-01 typecheck fails on a type error and shows its location", () => {
    const file = stageFixture("type-error.ts", "gates/typecheck/type-error.ts");
    const result = typecheck("gates/typecheck");
    expect(result.status).not.toBe(0);
    expect(result.output).toContain(file.replace("test/gates/.scratch/gates/typecheck/", ""));
    expect(result.output).toMatch(/type-error\.ts\(1,\d+\)|type-error\.ts:1:\d+/);
    expect(result.output).toContain("TS2322");
  });
});
