import { pair } from "./parity.ts";
import { median, p95 } from "./quantiles.ts";
import type { SuiteReport } from "./suite-report.ts";

type Runner = SuiteReport["runner"];

/** What both sides of a pair must share. */
export interface Conditions {
  readonly revision: string;
  readonly binary: string;
  readonly fixtures: string;
  readonly services: string;
}

export interface Run {
  /** Wall time of the whole command, as the caller sees it. */
  readonly wallMs: number;
  /** Peak of the process tree, absent where it cannot be read. */
  readonly peakRssBytes?: number;
  readonly conditions: Conditions;
  readonly report: SuiteReport;
}

export interface Pair {
  readonly first: Runner;
  readonly cucumber: Run;
  readonly rust: Run;
}

export interface Distribution {
  readonly runner: Runner;
  readonly workers: number;
  readonly samples: number;
  readonly wallMs: readonly number[];
  readonly setupMs: readonly number[];
  readonly medianMs?: number;
  readonly p95Ms?: number;
  readonly peakRssBytes?: number;
}

export interface Invalid {
  readonly pair: number;
  readonly workers: number;
  readonly causes: readonly string[];
}

export interface Flake {
  readonly runner: Runner;
  readonly id: string;
  readonly failures: number;
  readonly runs: number;
}

export interface Comparison {
  readonly distributions: readonly Distribution[];
  readonly invalid: readonly Invalid[];
  readonly flakes: readonly Flake[];
}

const causesOf = ({ cucumber, rust }: Pair): readonly string[] => {
  const [left, right] = [cucumber.conditions, rust.conditions];
  const changed = (["revision", "binary", "fixtures"] as const)
    .filter((key) => left[key] !== right[key])
    .map((key) => `${key} differs`);
  const environment = [
    ...changed,
    ...(cucumber.report.workers === rust.report.workers ? [] : ["workers differ"]),
    ...(left.services === "up" && right.services === "up" ? [] : ["services unavailable"]),
  ];
  if (environment.length > 0) return environment;
  const reports = [cucumber.report, rust.report];
  const incomplete = reports
    .filter(({ cases }) => cases.length === 0)
    .map(({ runner }) => `incomplete pair: ${runner} reported no case`);
  if (incomplete.length > 0) return incomplete;
  const differences = pair(cucumber.report, rust.report).map(
    ({ id, reason }) => `${id}: ${reason}`,
  );
  if (differences.length > 0) return differences;
  return reports.filter(({ success }) => !success).map(({ runner }) => `${runner} run failed`);
};

const setupOf = ({ report }: Run): number =>
  report.phases
    .filter(({ phase }) => phase === "setup")
    .reduce((longest, { startMs, endMs }) => Math.max(longest, endMs - startMs), 0);

const distributionOf = (runs: readonly Run[]): Distribution => {
  const { runner, workers } = runs[0]!.report;
  const wallMs = runs.map((run) => run.wallMs);
  const rss = runs.flatMap((run) => (run.peakRssBytes === undefined ? [] : [run.peakRssBytes]));
  const middle = median(wallMs);
  const tail = p95(wallMs);
  return {
    runner,
    workers,
    samples: runs.length,
    wallMs,
    setupMs: runs.map(setupOf),
    ...(middle === undefined ? {} : { medianMs: middle }),
    ...(tail === undefined ? {} : { p95Ms: tail }),
    ...(rss.length === 0 ? {} : { peakRssBytes: Math.max(...rss) }),
  };
};

/** A case is flaky when the same runner both failed and passed it across the runs. */
const flakesOf = (runs: readonly Run[]): readonly Flake[] => {
  const results = runs.flatMap(({ report }) =>
    report.cases.map(({ id, status }) => ({ runner: report.runner, id, status })),
  );
  return [...Map.groupBy(results, ({ runner, id }) => `${runner} ${id}`).values()].flatMap(
    (same) => {
      const failures = same.filter(({ status }) => status !== "passed").length;
      const { runner, id } = same[0]!;
      return failures === 0 || failures === same.length
        ? []
        : [{ runner, id, failures, runs: same.length }];
    },
  );
};

/** Distributions of the valid pairs, and why the others were left out. Names no winner. */
export const compare = (pairs: readonly Pair[]): Comparison => {
  const judged = pairs.map((entry, index) => ({
    entry,
    invalid: {
      pair: index + 1,
      workers: entry.cucumber.report.workers,
      causes: causesOf(entry),
    },
  }));
  const valid = judged
    .filter(({ invalid }) => invalid.causes.length === 0)
    .flatMap(({ entry }) => [entry.cucumber, entry.rust]);
  return {
    distributions: [
      ...Map.groupBy(valid, ({ report }) => `${report.runner} ${report.workers}`).values(),
    ].map(distributionOf),
    invalid: judged.map(({ invalid }) => invalid).filter(({ causes }) => causes.length > 0),
    flakes: flakesOf(pairs.flatMap((entry) => [entry.cucumber, entry.rust])),
  };
};
