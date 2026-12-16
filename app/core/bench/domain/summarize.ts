import { median, p95 } from "./quantiles.ts";

export interface Sample {
  readonly command: string;
  readonly addons: number;
  readonly cache: string;
  readonly durationMs: number;
  /** Absent when the platform does not report it. */
  readonly rssBytes?: number;
  readonly failed: boolean;
}

export interface Row {
  readonly command: string;
  readonly addons: number;
  readonly cache: string;
  readonly samples: number;
  readonly failures: number;
  /** Timings of the successful samples, in measurement order. */
  readonly durationsMs: readonly number[];
  readonly medianMs?: number;
  readonly p95Ms?: number;
  readonly peakRssBytes?: number;
}

const conditionOf = (sample: Sample): string =>
  JSON.stringify([sample.command, sample.addons, sample.cache]);

const rowOf = (samples: readonly Sample[]): Row => {
  const { command, addons, cache } = samples[0]!;
  const succeeded = samples.filter((sample) => !sample.failed);
  const durationsMs = succeeded.map((sample) => sample.durationMs);
  const rss = succeeded.flatMap((sample) =>
    sample.rssBytes === undefined ? [] : [sample.rssBytes],
  );
  const middle = median(durationsMs);
  const tail = p95(durationsMs);
  return {
    command,
    addons,
    cache,
    samples: samples.length,
    failures: samples.length - succeeded.length,
    durationsMs,
    ...(middle === undefined ? {} : { medianMs: middle }),
    ...(tail === undefined ? {} : { p95Ms: tail }),
    ...(rss.length === 0 ? {} : { peakRssBytes: Math.max(...rss) }),
  };
};

/** One row per measured condition; conditions are never pooled (REQ-PERF-01). */
export const summarize = (samples: readonly Sample[]): readonly Row[] =>
  [...Map.groupBy(samples, conditionOf).values()].map(rowOf);
