/** Console methods that write to the terminal. */
const CONSOLE_METHODS = ["log", "info", "warn", "error", "debug", "dir", "table", "trace"] as const;

type Write = typeof process.stdout.write;

/**
 * Runs `work` with `process.stdout.write`, `process.stderr.write` and the console methods replaced by
 * counters, and restores them afterwards, even when `work` throws. The writes are swallowed, so a
 * misbehaving handler cannot clutter the test output, and a write callback is still called. Used by
 * `verifyAddon` to find handlers that bypass the host's presentation (REQ-TKIT-08).
 */
export const captureTerminalWrites = async <T>(
  work: () => Promise<T>,
): Promise<{ readonly value: T; readonly writes: number }> => {
  let writes = 0;
  const original = { stdout: process.stdout.write, stderr: process.stderr.write };
  const consoleOriginal = new Map(CONSOLE_METHODS.map((name) => [name, console[name]]));

  const counting = ((_chunk: unknown, encoding?: unknown, callback?: unknown): boolean => {
    writes += 1;
    const done = typeof encoding === "function" ? encoding : callback;
    if (typeof done === "function") (done as () => void)();
    return true;
  }) as Write;

  process.stdout.write = counting;
  process.stderr.write = counting;
  for (const name of CONSOLE_METHODS) {
    console[name] = () => {
      writes += 1;
    };
  }
  try {
    const value = await work();
    return { value, writes };
  } finally {
    process.stdout.write = original.stdout;
    process.stderr.write = original.stderr;
    for (const [name, method] of consoleOriginal) Object.assign(console, { [name]: method });
  }
};
