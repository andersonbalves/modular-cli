const ESC = String.fromCharCode(27);
const CLEAR_LINE = `\r${ESC}[2K`;
const HIDE_CURSOR = `${ESC}[?25l`;
const SHOW_CURSOR = `${ESC}[?25h`;

/** The one writer of stderr while a command runs: log lines and the active line never interleave (REQ-PRES-10). */
export interface StderrCoordinator {
  /** A whole line of log text; the active line is cleared before it and redrawn after it. */
  log(text: string): void;
  /** Shows or replaces the active line (no trailing newline). */
  show(line: string): void;
  /** Removes the active line, if any. */
  clear(): void;
  /** Restores the cursor if it was hidden. */
  restoreCursor(): void;
}

/**
 * Wraps a stderr write function. A write error is swallowed: the terminal is not the command's
 * outcome (REQ-PRES-09).
 */
export const createStderrCoordinator = (write: (text: string) => void): StderrCoordinator => {
  let active: string | undefined;
  let cursorHidden = false;

  const safeWrite = (text: string): void => {
    try {
      write(text);
    } catch {
      // A closed or broken stderr never changes the command's result.
    }
  };

  return {
    log: (text) => {
      if (active === undefined) return safeWrite(text);
      safeWrite(`${CLEAR_LINE}${text}${text.endsWith("\n") ? "" : "\n"}${active}`);
    },
    show: (line) => {
      if (!cursorHidden) {
        cursorHidden = true;
        safeWrite(HIDE_CURSOR);
      }
      active = line;
      safeWrite(`${CLEAR_LINE}${line}`);
    },
    clear: () => {
      if (active === undefined) return;
      active = undefined;
      safeWrite(CLEAR_LINE);
    },
    restoreCursor: () => {
      if (!cursorHidden) return;
      cursorHidden = false;
      safeWrite(SHOW_CURSOR);
    },
  };
};
