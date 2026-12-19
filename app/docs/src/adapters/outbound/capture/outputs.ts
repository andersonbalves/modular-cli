import { mkdir, rename, rm } from "node:fs/promises";

export async function requireRegistry(signal: AbortSignal): Promise<void> {
  try {
    const response = await fetch("http://localhost:48873/-/ping", {
      signal: AbortSignal.any([signal, AbortSignal.timeout(3000)]),
    });
    if (!response.ok) throw new Error("unavailable");
  } catch {
    if (signal.aborted) throw new Error("interrupted");
    throw new Error(
      "local registry unavailable at localhost:48873; start it with task registry:up",
    );
  }
}

/** Replace only after all generation succeeds; retain the previous directory on failure. */
export async function promote(output: string, staging: string): Promise<void> {
  const lock = `${output}.lock`;
  try {
    await mkdir(lock);
  } catch {
    throw new Error("capture output is busy; retry after the other run finishes");
  }
  const previous = `${staging}.previous`;
  let movedPrevious = false;
  try {
    try {
      await rename(output, previous);
      movedPrevious = true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    try {
      await rename(staging, output);
    } catch (error) {
      if (movedPrevious) await rename(previous, output);
      throw error;
    }
    if (movedPrevious) await rm(previous, { recursive: true, force: true });
  } finally {
    await rm(lock, { recursive: true, force: true });
  }
}
