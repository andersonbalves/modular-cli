import { removeStagedGeneration } from "../../adapters/outbound/filesystem/generations-fs.js";
import type { PreparedAddonTransaction } from "./prepare.flow.js";

/** A cleanup step that failed, reported apart from the error that caused the cleanup. */
export type CleanupFailure = "staging" | "lock";

/**
 * Deletes uncommitted staging and releases the lock (idempotent). It lives outside the commit flow
 * so that cleanup never depends on that module being loadable (REQ-MOD-06).
 */
export const abortPrepared = async (
  prepared: PreparedAddonTransaction,
): Promise<readonly CleanupFailure[]> => {
  const failures: CleanupFailure[] = [];
  await removeStagedGeneration(prepared.staged.tempDir).catch(() => failures.push("staging"));
  await prepared.lock.release().catch(() => failures.push("lock"));
  return failures;
};
