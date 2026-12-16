export interface Interval {
  readonly phase: string;
  readonly worker: string;
  readonly startMs: number;
  readonly endMs: number;
}

export interface PhaseTime {
  /** Elapsed time during which at least one worker was in the phase. */
  readonly wallMs: number;
  /** Sum over workers. */
  readonly busyMs: number;
}

export interface PhaseAccount {
  readonly totalMs: number;
  readonly phases: Readonly<Record<string, PhaseTime>>;
  /** Total wall time no phase covers: process start, discovery, reporting. */
  readonly unaccountedMs: number;
}

const covered = (intervals: readonly Interval[]): number => {
  let total = 0;
  let reached = -Infinity;
  for (const { startMs, endMs } of [...intervals].sort((a, b) => a.startMs - b.startMs)) {
    total += Math.max(0, endMs - Math.max(startMs, reached));
    reached = Math.max(reached, endMs);
  }
  return total;
};

/** Separates the phases of one suite run from its overall wall time (REQ-PERF-02). */
export const accountPhases = (intervals: readonly Interval[], totalMs: number): PhaseAccount => ({
  totalMs,
  phases: Object.fromEntries(
    [...Map.groupBy(intervals, (interval) => interval.phase)].map(([phase, own]) => [
      phase,
      {
        wallMs: covered(own),
        busyMs: own.reduce((sum, { startMs, endMs }) => sum + endMs - startMs, 0),
      },
    ]),
  ),
  unaccountedMs: totalMs - covered(intervals),
});
