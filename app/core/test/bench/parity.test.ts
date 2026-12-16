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

  test("a missing or duplicated case is named with the runner", () => {
    expect(diff([passed("a:1"), passed("a:2")], [passed("a:1")])).toEqual([
      { id: "a:2", reason: "missing in rust" },
    ]);
    expect(diff([passed("a:1")], [passed("a:1"), passed("a:1")])).toEqual([
      { id: "a:1", reason: "duplicated in rust" },
    ]);
  });

  test("a case neither runner passed is still a failure, named with its step", () => {
    const undefinedStep = passed("a:1", {
      status: "undefined",
      steps: [{ text: "faço algo", status: "undefined" }],
    });
    expect(diff([undefinedStep], [undefinedStep])).toEqual([
      { id: "a:1", reason: 'cucumber: undefined at "faço algo"' },
      { id: "a:1", reason: 'rust: undefined at "faço algo"' },
    ]);
  });

  test("different steps or process exits diverge", () => {
    expect(diff([passed("a:1")], [passed("a:1", { exits: [{ code: 2, signal: null }] })])).toEqual([
      { id: "a:1", reason: "process exits differ" },
    ]);
    expect(diff([passed("a:1")], [passed("a:1", { steps: [] })])).toEqual([
      { id: "a:1", reason: "steps differ" },
    ]);
  });
});
