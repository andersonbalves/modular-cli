import type { TerminalPort } from "../../../domain/watch/watch-ports.js";

/** ANSI "show cursor": a killed TUI may leave the cursor hidden. */
export const SHOW_CURSOR = "\u001B[?25h";

/** POSIX `stty`: the saved line discipline is the only reliable way back after a SIGKILL (ADR 0017, design D5). */
export interface SttyPort {
  /** `stty -g` of the terminal on stdin, or `undefined` when it cannot be read. */
  readonly capture: () => string | undefined;
  /** `stty <state>` on the terminal on stdin. */
  readonly apply: (state: string) => void;
}

export interface TerminalFacts {
  readonly stdinIsTty: boolean;
  readonly stderrIsTty: boolean;
  readonly stdin: { readonly setRawMode?: (mode: boolean) => unknown };
  readonly writeStderr: (text: string) => void;
  /** Absent where there is no `stty` (Windows). */
  readonly stty?: SttyPort;
}

/**
 * Restores what a child that owned the terminal may have left on: a hidden cursor and raw mode.
 * The line discipline is captured now, before any child runs, and put back after each child: on
 * Linux a SIGKILLed child leaves raw mode on, and `setRawMode(false)` of the supervisor cannot undo
 * it because libuv only reverts what its own handle set. Without `stty` it falls back to
 * `setRawMode(false)`. The escape goes to stderr, so the supervisor never writes to stdout
 * (REQ-WATCH-01, REQ-WATCH-07). It never reads stdin.
 */
export const createTerminal = (facts: TerminalFacts): TerminalPort => {
  const saved = facts.stdinIsTty ? facts.stty?.capture() : undefined;
  return {
    restore: () => {
      if (facts.stderrIsTty) facts.writeStderr(SHOW_CURSOR);
      if (!facts.stdinIsTty) return;
      if (saved !== undefined && facts.stty !== undefined) facts.stty.apply(saved);
      else if (typeof facts.stdin.setRawMode === "function") facts.stdin.setRawMode(false);
    },
  };
};
