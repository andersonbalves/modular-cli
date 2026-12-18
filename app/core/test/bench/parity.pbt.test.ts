import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { pair } from "../../bench/domain/parity.ts";
import type { CaseResult, SuiteReport } from "../../bench/domain/suite-report.ts";

const passed = (id: string, extra: Partial<CaseResult> = {}): CaseResult => ({
  id,
  status: "passed",
  steps: [{ text: "executo", status: "passed" }],
  exits: [{ code: 0, signal: null }],
  ...extra,
});

const report = (runner: SuiteReport["runner"], cases: readonly CaseResult[]): SuiteReport => ({
  runner,
  workers: 1,
  success: true,
  totalMs: 1,
  phases: [],
  cases,
});

const diff = (left: readonly CaseResult[], right: readonly CaseResult[]) =>
  pair(report("cucumber", left), report("rust", right));

describe("REQ-RUN-02 parity verdict", () => {
  test("equal evidence in any order has no differences", () => {
    fc.assert(
      fc.property(
        fc.uniqueArray(fc.string({ minLength: 1 }), { maxLength: 20 }),
        (ids: string[]) => {
          const cases = ids.map((id) => passed(id));
          expect(diff(cases, [...cases].reverse())).toEqual([]);
        },
      ),
    );
  });
});
