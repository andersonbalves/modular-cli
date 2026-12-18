import { isDeterminate } from "./progress-line.js";

export type ProgressStatus = "active" | "done" | "failed";

export interface ProgressState {
  readonly value: number;
  /** Only a positive integer; anything else is dropped and the progress is indeterminate. */
  readonly total: number | undefined;
  readonly label: string | undefined;
  readonly status: ProgressStatus;
}

export type ProgressEvent =
  | { readonly type: "advance"; readonly by?: number }
  | { readonly type: "set"; readonly value: number; readonly label?: string }
  | { readonly type: "done" }
  | { readonly type: "fail" };

export const initialProgress = (total: number | undefined, label?: string): ProgressState => ({
  value: 0,
  total: isDeterminate(total) ? total : undefined,
  label,
  status: "active",
});

const bounded = (value: number, total: number | undefined): number =>
  Math.min(Math.max(value, 0), total ?? Number.MAX_SAFE_INTEGER);

/**
 * The pure state of a progress handle (REQ-PRES-08). The value stays within `[0, total]` and never
 * decreases, `advance` ignores steps that are negative or not finite, and a finished handle (`done` or
 * `fail`) is returned unchanged. Misuse is clamped, never an error (REQ-PRES-09).
 */
export const reduceProgress = (state: ProgressState, event: ProgressEvent): ProgressState => {
  if (state.status !== "active") return state;
  switch (event.type) {
    case "advance": {
      const step = event.by ?? 1;
      if (!Number.isFinite(step) || step <= 0) return state;
      return { ...state, value: bounded(state.value + step, state.total) };
    }
    case "set": {
      const label = event.label ?? state.label;
      if (!Number.isFinite(event.value)) return { ...state, label };
      return { ...state, label, value: Math.max(state.value, bounded(event.value, state.total)) };
    }
    case "done":
      return { ...state, value: state.total ?? state.value, status: "done" };
    case "fail":
      return { ...state, status: "failed" };
  }
};
