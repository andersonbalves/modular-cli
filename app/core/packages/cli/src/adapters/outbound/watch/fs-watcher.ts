import type { FSWatcher, Stats } from "node:fs";
import { basename, dirname, join } from "node:path";
import { pollingWarningLine } from "../../../domain/watch/watch-lines.js";
import type { Timers, WatcherPort } from "../../../domain/watch/watch-ports.js";

/** Names never watched (REQ-WATCH-02). */
const IGNORED = new Set(["node_modules", ".git"]);
const DEFAULT_POLL_MS = 1000;

export interface FsLike {
  readonly watch: (
    path: string,
    options: { recursive: boolean },
    listener: (event: string, filename: string | null) => void,
  ) => Pick<FSWatcher, "close" | "on">;
  readonly statSync: (path: string) => Pick<Stats, "size" | "mtimeMs" | "isDirectory">;
  readonly readdirSync: (path: string) => readonly string[];
}

export interface FsWatcherDeps {
  readonly fs: FsLike;
  readonly timers: Timers;
  /** `MODULAR_CLI_WATCH_INTERVAL`: polling instead of file system events (REQ-WATCH-09). */
  readonly pollIntervalMs?: number;
}

const isIgnored = (path: string): boolean => path.split(/[\\/]/u).some((part) => IGNORED.has(part));

const signatureOf = (stats: Pick<Stats, "size" | "mtimeMs">): string =>
  `${stats.size}:${stats.mtimeMs}`;

/** Every file under `root` (the root itself when it is a file), ignoring `node_modules` and `.git`. */
const scan = (fs: FsLike, root: string, into: Map<string, string>): void => {
  let stats;
  try {
    stats = fs.statSync(root);
  } catch {
    return;
  }
  if (!stats.isDirectory()) {
    into.set(root, signatureOf(stats));
    return;
  }
  for (const name of fs.readdirSync(root)) {
    if (!IGNORED.has(name)) scan(fs, join(root, name), into);
  }
};

const exists = (fs: FsLike, path: string): boolean => {
  try {
    fs.statSync(path);
    return true;
  } catch {
    return false;
  }
};

/**
 * Recursive `fs.watch` per root with a size and mtime comparison, so a write that changed nothing
 * is ignored. A watcher error or a missing root falls back to polling with a warning, and
 * `pollIntervalMs` selects polling from the start (REQ-WATCH-02, REQ-WATCH-09).
 */
export const createFsWatcher = ({ fs, timers, pollIntervalMs }: FsWatcherDeps): WatcherPort => ({
  watch: (roots, onChange, onWarning) => {
    const known = new Map<string, string>();
    for (const root of roots) scan(fs, root, known);
    const closers: (() => void)[] = [];
    let closed = false;

    const startPolling = (intervalMs: number): void => {
      const handle = timers.setInterval(() => {
        const seen = new Map<string, string>();
        for (const root of roots) scan(fs, root, seen);
        for (const [path, signature] of seen) {
          if (known.get(path) !== signature) onChange(path);
        }
        for (const path of known.keys()) {
          if (!seen.has(path)) onChange(path);
        }
        known.clear();
        for (const [path, signature] of seen) known.set(path, signature);
      }, intervalMs);
      closers.push(() => timers.clearInterval(handle));
    };

    const handleEvent = (path: string): void => {
      if (closed || isIgnored(path)) return;
      let signature = "gone";
      try {
        const stats = fs.statSync(path);
        if (stats.isDirectory()) return;
        signature = signatureOf(stats);
      } catch {
        // A removed file is a change too.
      }
      if (known.get(path) === signature) return;
      if (signature === "gone") known.delete(path);
      else known.set(path, signature);
      onChange(path);
    };

    const fallBack = (cause: string): void => {
      for (const close of closers.splice(0)) close();
      const intervalMs = pollIntervalMs ?? DEFAULT_POLL_MS;
      onWarning(pollingWarningLine(cause, intervalMs));
      startPolling(intervalMs);
    };

    if (pollIntervalMs !== undefined) {
      startPolling(pollIntervalMs);
    } else {
      try {
        for (const root of roots) {
          if (!exists(fs, root)) throw new Error("ENOENT");
          const isDirectory = fs.statSync(root).isDirectory();
          const target = isDirectory ? root : dirname(root);
          const watcher = fs.watch(target, { recursive: isDirectory }, (_event, filename) => {
            if (filename === null) return;
            const path = join(target, filename);
            if (!isDirectory && basename(path) !== basename(root)) return;
            handleEvent(path);
          });
          watcher.on("error", (error: unknown) => fallBack(causeOf(error)));
          closers.push(() => watcher.close());
        }
      } catch (error) {
        fallBack(causeOf(error));
      }
    }

    return {
      close: () => {
        closed = true;
        for (const close of closers.splice(0)) close();
      },
    };
  },
});

const causeOf = (error: unknown): string => {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === "string") return code;
  return error instanceof Error ? error.message : String(error);
};
