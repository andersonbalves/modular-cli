/** A spinner on stderr. Every method returns synchronously, never throws and has no failure value (REQ-PORT-10). */
export interface SpinnerHandle {
  /** Replaces the label. */
  update(label: string): void;
  /** Ends the spinner as a success line, `text` replacing the label. */
  succeed(text?: string): void;
  /** Ends the spinner as a failure line, `text` replacing the label. */
  fail(text?: string): void;
  /** Ends the spinner and clears its line. */
  stop(): void;
}

/** A progress bar on stderr. Values are clamped, never an error (REQ-PRES-08, REQ-PRES-09). */
export interface ProgressHandle {
  /** Moves forward by `n` steps (default 1); never decreases. */
  advance(n?: number): void;
  /** Moves to `value` steps, optionally changing the label. */
  set(value: number, label?: string): void;
  /** Ends the bar as a success. */
  done(): void;
  /** Ends the bar as a failure. */
  fail(): void;
}

export interface ProgressOptions {
  /** A positive integer; anything else makes the bar indeterminate. */
  readonly total: number;
  /** Text shown next to the bar. */
  readonly label?: string;
}

/**
 * Progress for headless handlers, owned by the Host: it writes to stderr only, adapts to TTY, CI,
 * `--verbose` and `--json`, and never changes a command's outcome (REQ-PRES-06 to REQ-PRES-09).
 */
export interface UiPort {
  /** Starts a spinner with `label`. */
  spinner(label: string): SpinnerHandle;
  /** Starts a progress bar. */
  progress(options: ProgressOptions): ProgressHandle;
}
