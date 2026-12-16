/** Smallest sample count from which a p95 is reported (REQ-PERF-01). */
export const P95_MIN_SAMPLES = 20;

const ascending = (values: readonly number[]): number[] =>
  [...values].sort((left, right) => left - right);

export const median = (values: readonly number[]): number | undefined => {
  const sorted = ascending(values);
  const middle = Math.floor(sorted.length / 2);
  if (sorted.length === 0) return undefined;
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1]! + sorted[middle]!) / 2;
};

/** Nearest-rank p95; absent when the samples cannot support it. */
export const p95 = (values: readonly number[]): number | undefined =>
  values.length < P95_MIN_SAMPLES
    ? undefined
    : ascending(values)[Math.ceil((values.length * 95) / 100) - 1];
