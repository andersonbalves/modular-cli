import { mkdir, readFile, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { writeFileAtomic } from "./atomic-write.js";

/** Read the current token; missing or unreadable pointers have no active token. */
export async function readPointer(path: string): Promise<string | undefined> {
  try {
    return (await readFile(path, "utf8")).trim();
  } catch {
    return undefined;
  }
}

export async function listPointerEntries(directory: string): Promise<readonly string[]> {
  try {
    return await readdir(directory);
  } catch {
    return [];
  }
}

export async function switchPointer(path: string, token: string): Promise<void> {
  await writeFileAtomic(path, `${token}\n`);
}

export async function removeStagedPointerDir(path: string): Promise<void> {
  await rm(path, { recursive: true, force: true });
}

/** Caller holds the relevant writer lock and supplies validated single-component names. */
export async function stagePointerDir(
  directory: string,
  token: string,
  cleanup: readonly string[],
): Promise<{ readonly tempDir: string; readonly finalDir: string }> {
  await mkdir(directory, { recursive: true });
  for (const stale of cleanup) await removeStagedPointerDir(join(directory, stale));
  const tempDir = join(directory, `${token}.tmp`);
  const finalDir = join(directory, token);
  await mkdir(tempDir, { recursive: true });
  return { tempDir, finalDir };
}
