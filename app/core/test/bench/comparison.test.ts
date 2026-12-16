import { describe, expect, test } from "vitest";
import { compare, type Run } from "../../bench/domain/comparison.ts";

const run = (runner: "cucumber" | "rust", extra: Partial<Run> = {}): Run => ({
  wallMs: 1000,
  peakRssBytes: 10,
  conditions: { revision: "abc", binary: "1", fixtures: "2", services: "up" },
  report: {
    runner,
    workers: 1,
    success: true,
    totalMs: 900,
    phases: [{ phase: "setup", worker: "0", startMs: 0, endMs: 100 }],
    cases: [
      { id: "a:1", status: "passed", steps: [], exits: [] },
      { id: "a:2", status: "passed", steps: [], exits: [] },
    ],
  },
  ...extra,
});

const pairOf = (cucumber: Run, rust: Run) => ({ first: "cucumber" as const, cucumber, rust });

describe("REQ-PERF-02 paired comparison", () => {
  test("mismatched environments invalidate the pair and name the difference", () => {
    const other = run("rust", {
      conditions: { revision: "abc", binary: "9", fixtures: "2", services: "up" },
    });
    const result = compare([pairOf(run("cucumber"), other)]);
    expect(result.invalid).toEqual([{ pair: 1, workers: 1, causes: ["binary differs"] }]);
    expect(result.distributions).toEqual([]);
  });

  test("unavailable services and different worker counts invalidate", () => {
    const down = { revision: "abc", binary: "1", fixtures: "2", services: "down" };
    const [first] = compare([
      pairOf(run("cucumber", { conditions: down }), run("rust", { conditions: down })),
    ]).invalid;
    expect(first?.causes).toEqual(["services unavailable"]);
    const four = run("rust");
    const result = compare([
      pairOf(run("cucumber"), { ...four, report: { ...four.report, workers: 4 } }),
    ]);
    expect(result.invalid[0]?.causes).toEqual(["workers differ"]);
  });

  test("a parity failure invalidates the pair and keeps the cause", () => {
    const rust = run("rust");
    const result = compare([
      pairOf(run("cucumber"), {
        ...rust,
        report: { ...rust.report, cases: [rust.report.cases[0]!] },
      }),
    ]);
    expect(result.invalid[0]?.causes).toEqual(["a:2: missing in rust"]);
  });

  test("only valid pairs reach the distributions, without naming a winner", () => {
    const result = compare([
      pairOf(run("cucumber"), run("rust", { wallMs: 500 })),
      pairOf(run("cucumber", { wallMs: 3000 }), run("rust", { wallMs: 700 })),
      pairOf(
        run("cucumber", { wallMs: 99_000 }),
        run("rust", { report: { ...run("rust").report, cases: [] } }),
      ),
    ]);
    expect(result.distributions).toEqual([
      expect.objectContaining({ runner: "cucumber", workers: 1, samples: 2, medianMs: 2000 }),
      expect.objectContaining({ runner: "rust", workers: 1, samples: 2, medianMs: 600 }),
    ]);
    expect(result.distributions[0]).not.toHaveProperty("p95Ms");
    expect(Object.keys(result)).toEqual(["distributions", "invalid", "flakes"]);
  });

  test("a case that fails in some runs and passes in others is a flake", () => {
    const rust = run("rust");
    const failing: Run = {
      ...rust,
      report: {
        ...rust.report,
        cases: [{ ...rust.report.cases[0]!, status: "failed" }, rust.report.cases[1]!],
      },
    };
    const result = compare([pairOf(run("cucumber"), failing), pairOf(run("cucumber"), rust)]);
    expect(result.flakes).toEqual([{ runner: "rust", id: "a:1", failures: 1, runs: 2 }]);
  });

  test("a runner that crashed or reported no case leaves an incomplete pair", () => {
    const empty = (runner: "cucumber" | "rust") => {
      const base = run(runner);
      return { ...base, report: { ...base.report, success: false, cases: [] } };
    };
    const [first] = compare([pairOf(empty("cucumber"), empty("rust"))]).invalid;
    expect(first?.causes).toEqual([
      "incomplete pair: cucumber reported no case",
      "incomplete pair: rust reported no case",
    ]);
  });

  test("a failed run with every case passed is still invalid", () => {
    const base = run("rust");
    const failed = { ...base, report: { ...base.report, success: false } };
    const [first] = compare([pairOf(run("cucumber"), failed)]).invalid;
    expect(first?.causes).toEqual(["rust run failed"]);
  });
});
