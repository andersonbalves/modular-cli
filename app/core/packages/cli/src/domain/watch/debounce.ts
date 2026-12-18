/** Quiet time without a change before the supervisor restarts the command (REQ-WATCH-03). */
export const QUIET_MS = 300;

/** One restart waiting for the burst of changes to end. Absent when nothing changed. */
export interface DebounceState {
  readonly pending?: { readonly firstPath: string; readonly lastAt: number };
}

export interface RestartDecision {
  readonly firstPath: string;
}

export const initialDebounce: DebounceState = {};

/** Pure: records a change; the first path of a burst is kept, the quiet window restarts. */
export const onChange = (state: DebounceState, path: string, at: number): DebounceState => ({
  pending: { firstPath: state.pending?.firstPath ?? path, lastAt: at },
});

/** Pure: the time at which a restart becomes due, or `undefined` when nothing is pending. */
export const dueAt = (state: DebounceState, quietMs: number = QUIET_MS): number | undefined =>
  state.pending === undefined ? undefined : state.pending.lastAt + quietMs;

/** Pure: one restart decision once the window has been quiet for `quietMs`; the state is then cleared. */
export const poll = (
  state: DebounceState,
  now: number,
  quietMs: number = QUIET_MS,
): { readonly state: DebounceState; readonly restart?: RestartDecision } => {
  const due = dueAt(state, quietMs);
  return due !== undefined && now >= due && state.pending !== undefined
    ? { state: initialDebounce, restart: { firstPath: state.pending.firstPath } }
    : { state };
};

/**
 * Pure: replays timed changes and returns the restarts they cause, in order. Used by tests and
 * property tests to state the burst rule without a clock.
 */
export const restartsFor = (
  changes: readonly { readonly path: string; readonly at: number }[],
  quietMs: number = QUIET_MS,
): readonly (RestartDecision & { readonly at: number })[] => {
  const restarts: (RestartDecision & { at: number })[] = [];
  let state = initialDebounce;
  const flush = (until: number): void => {
    const due = dueAt(state, quietMs);
    if (due !== undefined && due <= until) {
      const { restart, state: next } = poll(state, due, quietMs);
      if (restart !== undefined) restarts.push({ ...restart, at: due });
      state = next;
    }
  };
  for (const change of changes) {
    flush(change.at);
    state = onChange(state, change.path, change.at);
  }
  flush(Number.POSITIVE_INFINITY);
  return restarts;
};
