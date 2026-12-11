/** 2026-01-01T00:00:00.000Z: the fixed epoch every deterministic clock starts from (REQ-TKIT-07). */
export const FIXED_EPOCH = 1_767_225_600_000;

export type Clock = () => number;

/** Each reading advances one millisecond, so durations are positive and identical on every run. */
export const createCounterClock = (start: number = FIXED_EPOCH): Clock => {
  let current = start;
  return () => current++;
};
