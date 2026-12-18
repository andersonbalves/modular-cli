/** Capabilities the supervisor needs from the outside; adapters implement them (ADR 0017). */

export interface Timers {
  readonly now: () => number;
  readonly setTimeout: (callback: () => void, ms: number) => unknown;
  readonly clearTimeout: (handle: unknown) => void;
  readonly setInterval: (callback: () => void, ms: number) => unknown;
  readonly clearInterval: (handle: unknown) => void;
}

export interface WatchHandle {
  readonly close: () => void;
}

export interface WatcherPort {
  /** Calls `onChange` with the absolute path of every change under `roots`; `onWarning` with a ready status line. */
  readonly watch: (
    roots: readonly string[],
    onChange: (path: string) => void,
    onWarning: (line: string) => void,
  ) => WatchHandle;
}

export interface ChildHandle {
  /** Resolves with the exit code, or 130 + signal-style 1 when the child died by a signal. */
  readonly exited: Promise<number>;
  /** Asks the child to end (graceful, then forced) and resolves once it is gone. */
  readonly stop: () => Promise<void>;
}

export interface SpawnerPort {
  readonly spawn: (argv: readonly string[]) => ChildHandle;
}

export interface TerminalPort {
  /** Leaves the terminal usable after a child that owned it: cursor visible, line mode (REQ-WATCH-07). */
  readonly restore: () => void;
}
