import { randomBytes } from "node:crypto";
import { mkdir, open, readdir, rename, rm, stat } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

const TEMP_MARKER = ".tmp-";
const TEMP_PATTERN = /\.tmp-(\d+)-[0-9a-f]+$/;
/** A temporary file this old is stale even if its pid was reused by another process. */
const MAX_TEMP_AGE_MS = 10 * 60 * 1000;

/** Temporary name in the same directory as `path`, so the final rename never crosses filesystems. */
export const tempNameFor = (path: string, pid: number, suffix: string): string =>
  `${path}${TEMP_MARKER}${pid}-${suffix}`;

/** Writes `content` to a temporary file next to `path` and renames it over `path` (REQ-HOME-06). */
export const writeFileAtomic = async (
  path: string,
  content: string,
  options: { readonly mode?: number } = {},
): Promise<void> => {
  await mkdir(dirname(path), { recursive: true });
  const temp = tempNameFor(path, process.pid, randomBytes(4).toString("hex"));
  try {
    const handle = await open(temp, "wx", options.mode ?? 0o644);
    try {
      await handle.writeFile(content);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temp, path);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
};

const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
};

/** Removes temporary files left by writers that no longer exist. Returns what it removed. */
export const removeStaleTemps = async (directory: string, now: number): Promise<string[]> => {
  let names: string[];
  try {
    names = await readdir(directory);
  } catch {
    return [];
  }
  const removed: string[] = [];
  for (const name of names) {
    const match = TEMP_PATTERN.exec(name);
    if (match === null) continue;
    const file = join(directory, name);
    try {
      const { mtimeMs } = await stat(file);
      const pid = Number(match[1]);
      if (isAlive(pid) && now - mtimeMs < MAX_TEMP_AGE_MS) continue;
      await rm(file, { force: true });
      removed.push(basename(file));
    } catch {
      // Raced with its owner finishing: nothing to clean.
    }
  }
  return removed;
};
