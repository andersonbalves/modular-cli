import type { Interval } from "./phases.ts";

/** The shape both acceptance runners are reduced to. */
export type Status = "passed" | "failed" | "skipped" | "undefined" | "ambiguous" | "pending";

export interface StepResult {
  readonly text: string;
  readonly status: Status;
  readonly message?: string;
}

export interface Exit {
  readonly code: number | null;
  readonly signal: string | null;
}

export interface CaseResult {
  /** `features/x.feature:<scenario line>`, plus `:<example row line>` for outlines. */
  readonly id: string;
  readonly status: Status;
  /** Hook steps are not listed; their failure shows in the case status. */
  readonly steps: readonly StepResult[];
  /** Exit of every process the case started, in a stable order. */
  readonly exits: readonly Exit[];
}

export interface SuiteReport {
  readonly runner: "cucumber" | "rust";
  readonly workers: number;
  readonly success: boolean;
  readonly totalMs: number;
  /** Relative to the start of the run. */
  readonly phases: readonly Interval[];
  readonly cases: readonly CaseResult[];
}
