import {
  collectOldGenerations,
  removeStagedGeneration,
  stageGeneration,
} from "../adapters/outbound/filesystem/generations-fs.js";
import { takeResourceLocks } from "../adapters/outbound/filesystem/lock-file.js";
import {
  executeJournaledCommit,
  recoverPendingJournal,
} from "../application/addons/journal-recovery.js";
import type { HomePaths, LifecycleStorePort } from "../ports.js";

/** The file system implementation of the transaction effects, composed for one CLI home. */
export const createLifecycleStore = (paths: HomePaths): LifecycleStorePort => ({
  lock: (metadata, options) => takeResourceLocks(paths.locksDir, ["addons"], metadata, options),
  recover: () => recoverPendingJournal(paths),
  stage: () => stageGeneration(paths),
  discard: removeStagedGeneration,
  commit: (journal, options) => executeJournaledCommit(paths, journal, options),
  collect: (current, previous, metadata, options) =>
    collectOldGenerations(paths, current, previous, metadata, options),
});
