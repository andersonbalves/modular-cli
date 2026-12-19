import { readdir } from "node:fs/promises";
import { join } from "node:path";
import type { LocalEntry } from "../../domain/mentions.js";

const SKIPPED = new Set([".git", "node_modules"]);

/**
 * Names under `cwd`, breadth first, without `.git` and `node_modules`. Only names are read, never
 * contents; the SDK has no file system permission, so this stays in the addon's shell (ADR 0023).
 * Unreadable directories are skipped.
 */
export const listLocalEntries = async (
  cwd: string,
  signal: AbortSignal,
  limit = 5000,
): Promise<readonly LocalEntry[]> => {
  const found: LocalEntry[] = [];
  const queue = [""];
  for (let dir = queue.shift(); dir !== undefined && found.length < limit; dir = queue.shift()) {
    if (signal.aborted) break;
    const children = await readdir(join(cwd, dir), { withFileTypes: true }).catch(() => []);
    for (const child of children.toSorted((a, b) => a.name.localeCompare(b.name))) {
      if (SKIPPED.has(child.name) || found.length >= limit) continue;
      const path = dir === "" ? child.name : `${dir}/${child.name}`;
      if (child.isDirectory()) {
        found.push({ path, kind: "dir" });
        queue.push(path);
      } else if (child.isFile()) found.push({ path, kind: "file" });
    }
  }
  return found;
};
