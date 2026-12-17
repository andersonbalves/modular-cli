import { join } from "node:path";
import { takeLock, type LockMetadata } from "../filesystem/lock-file.js";

/** Wait for the auth lock; refresh must re-read tokens after acquiring it. */
export const withAuthLock = async <T>(
  root: string,
  metadata: LockMetadata,
  signal: AbortSignal,
  operation: () => Promise<T>,
): Promise<T> => {
  for (;;) {
    if (signal.aborted) throw new Error("cancelled");
    const result = await takeLock(join(root, "locks", "auth.lock"), metadata);
    if (result.isOk()) {
      try {
        return await operation();
      } finally {
        await result.value.release();
      }
    }
    if (result.error.code !== "OPERATION_IN_PROGRESS") throw new Error(result.error.message);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        signal.removeEventListener("abort", abort);
        resolve();
      }, 25);
      const abort = () => {
        clearTimeout(timer);
        reject(new Error("cancelled"));
      };
      signal.addEventListener("abort", abort, { once: true });
      if (signal.aborted) abort();
    });
  }
};
