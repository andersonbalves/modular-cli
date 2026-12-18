/** Two Ctrl+C presses closer than this end the supervisor at once (REQ-WATCH-06). */
export const DOUBLE_PRESS_MS = 1000;

/** `running`: a child owns the terminal. `stopping`: a child was asked to end. `idle`: waiting for a change. */
export type Phase = "running" | "idle" | "stopping";

export interface WatchState {
  readonly phase: Phase;
  /** Time of the previous Ctrl+C, for the double press rule. */
  readonly lastSigintAt?: number;
  /** A stopping child is to be replaced by a new run once it has ended. */
  readonly restartAfterStop: boolean;
}

export type WatchEvent =
  | { readonly type: "child-started" }
  | { readonly type: "child-exited" }
  | { readonly type: "restart-due" }
  | { readonly type: "sigint"; readonly at: number };

/** What the shell does next. `exit` stops any child first. */
export type WatchEffect =
  | { readonly type: "none" }
  | { readonly type: "start-child" }
  | { readonly type: "stop-child" }
  | { readonly type: "exit"; readonly code: 0 | 130 };

export const initialWatchState: WatchState = { phase: "idle", restartAfterStop: false };

const none: WatchEffect = { type: "none" };

/**
 * Pure transition (REQ-WATCH-06, REQ-WATCH-04). Ctrl+C reaches the child on its own (same
 * foreground group), so a single press while a child runs only records the interruption. The
 * supervisor exits with 0 only from `idle`; a double press exits at once whatever the phase.
 */
export const transition = (
  state: WatchState,
  event: WatchEvent,
): { readonly state: WatchState; readonly effect: WatchEffect } => {
  switch (event.type) {
    case "child-started":
      return { state: { ...state, phase: "running", restartAfterStop: false }, effect: none };
    case "child-exited":
      return state.phase === "stopping" && state.restartAfterStop
        ? {
            state: { ...state, phase: "running", restartAfterStop: false },
            effect: { type: "start-child" },
          }
        : { state: { ...state, phase: "idle", restartAfterStop: false }, effect: none };
    case "restart-due":
      if (state.phase === "idle") {
        return { state: { ...state, phase: "running" }, effect: { type: "start-child" } };
      }
      return {
        state: { ...state, phase: "stopping", restartAfterStop: true },
        effect: state.phase === "running" ? { type: "stop-child" } : none,
      };
    case "sigint": {
      const next = { ...state, lastSigintAt: event.at };
      const double =
        state.lastSigintAt !== undefined && event.at - state.lastSigintAt < DOUBLE_PRESS_MS;
      if (double) return { state: next, effect: { type: "exit", code: 130 } };
      if (state.phase === "idle") return { state: next, effect: { type: "exit", code: 0 } };
      // A pressed Ctrl+C cancels a pending restart: the user is leaving the run.
      return { state: { ...next, restartAfterStop: false }, effect: none };
    }
  }
};
