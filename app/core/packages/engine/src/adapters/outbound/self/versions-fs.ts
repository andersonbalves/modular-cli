import { access, rename } from "node:fs/promises";
import { join } from "node:path";
import semver from "semver";
import {
  listPointerEntries,
  readPointer,
  stagePointerDir,
  switchPointer,
} from "../filesystem/pointer-dir.js";

const validVersion = (value: string): boolean => semver.valid(value) === value;

export async function readCurrentVersion(path: string): Promise<string | undefined> {
  const token = await readPointer(path);
  return token !== undefined && validVersion(token) ? token : undefined;
}

/** Caller serializes writers with the self-update lock. */
export async function stageVersion(
  directory: string,
  version: string,
  options: { readonly allowExisting?: boolean } = {},
): Promise<{ readonly version: string; readonly tempDir: string; readonly finalDir: string }> {
  if (!validVersion(version)) throw new Error(`Invalid version: ${version}`);
  const finalDir = join(directory, version);
  try {
    await access(finalDir);
    if (options.allowExisting !== true) throw new Error(`Version already exists: ${version}`);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const entries = await listPointerEntries(directory);
  const cleanup = entries.filter(
    (entry) => entry.endsWith(".tmp") && validVersion(entry.slice(0, -4)),
  );
  return { version, ...(await stagePointerDir(directory, version, cleanup)) };
}

export async function commitVersion(
  pointer: string,
  stage: { readonly version: string; readonly tempDir: string; readonly finalDir: string },
): Promise<void> {
  await rename(stage.tempDir, stage.finalDir);
  await switchPointer(pointer, stage.version);
}
