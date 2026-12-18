import type { TerminalPort } from "../../../domain/watch/watch-ports.js";

/** ANSI "show cursor": a killed TUI may leave the cursor hidden. */
export const SHOW_CURSOR = "\u001B[?25h";

export interface TerminalFacts {
  readonly stdinIsTty: boolean;
  readonly stderrIsTty: boolean;
  readonly stdin: { readonly setRawMode?: (mode: boolean) => unknown };
  readonly writeStderr: (text: string) => void;
}

/**
 * Restores what a child that owned the terminal may have left on: a hidden cursor and raw mode.
 * The escape goes to stderr, so the supervisor never writes to stdout (REQ-WATCH-01).
 * It never reads stdin (REQ-WATCH-07).
 */
export const createTerminal = (facts: TerminalFacts): TerminalPort => ({
  restore: () => {
    if (facts.stderrIsTty) facts.writeStderr(SHOW_CURSOR);
    if (facts.stdinIsTty && typeof facts.stdin.setRawMode === "function") {
      facts.stdin.setRawMode(false);
    }
  },
});
