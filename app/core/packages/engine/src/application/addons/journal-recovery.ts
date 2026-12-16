import { join } from "node:path";
import { err, ok, type CliError, type Result } from "@modular-cli/sdk";
import type { HomePaths } from "../../domain/home/cli-home-layout.js";
import { decodeSecrets, type Secrets } from "../../domain/home/decode-secrets.js";
import { applyJournal, resolveJournal } from "../../domain/install/journal.js";
import {
  commitStagedGeneration,
  readCurrentGeneration,
  removeStagedGeneration,
  switchCurrentPointer,
} from "../../adapters/outbound/filesystem/generations-fs.js";
import {
  readJournal,
  readSecretsText,
  removeJournal,
  writeJournal,
  type CommitJournal,
} from "../../adapters/outbound/filesystem/journal-store.js";
import {
  takeResourceLocks,
  type FilesystemSafetyCheck,
  type LockMetadata,
} from "../../adapters/outbound/filesystem/lock-file.js";
import { writeSecrets } from "../../adapters/outbound/filesystem/secrets-writer.js";
import {
  writeAddonState,
  writeManifestCache,
} from "../../adapters/outbound/filesystem/state-writer.js";

export type CommitBoundary =
  | "after_journal"
  | "after_rename"
  | "after_pointer"
  | "after_state"
  | "after_cache"
  | "after_secrets"
  | "after_journal_delete";

export interface CommitBoundaryOptions {
  /** Optional test hook invoked at each write boundary to simulate process crashes. */
  readonly onBoundary?: (boundary: CommitBoundary) => Promise<void> | void;
  /** True when the caller already holds the `secrets` lock (e.g. uninstall). */
  readonly secretsLockHeld?: boolean;
  /** Lock metadata used when recovery needs to acquire the `secrets` lock. */
  readonly lockMetadata?: LockMetadata;
  /** Optional filesystem safety override (for tests). */
  readonly filesystemSafe?: FilesystemSafetyCheck;
}

const applyPostPointerWrites = async (
  paths: HomePaths,
  journal: CommitJournal,
  options: CommitBoundaryOptions = {},
): Promise<void> => {
  await writeAddonState(paths.addonsStateFile, journal.desiredState);
  await options.onBoundary?.("after_state");

  await writeManifestCache(paths.manifestCache, journal.desiredCache);
  await options.onBoundary?.("after_cache");

  if (journal.removeSecrets.length > 0) {
    const existingText = await readSecretsText(paths.secretsFile);
    const decoded = decodeSecrets(existingText, paths.secretsFile);
    const applied = applyJournal(
      {
        state: journal.desiredState,
        cache: journal.desiredCache,
        removeSecrets: journal.removeSecrets,
      },
      decoded.secrets,
    );
    await writeSecrets(paths.secretsFile, applied.secrets as Secrets);
    await options.onBoundary?.("after_secrets");
  }

  await removeJournal(paths.locksDir);
  await options.onBoundary?.("after_journal_delete");
};

/**
 * Executes the journaled commit sequence under the caller's held resource locks (D3).
 * Safe to interrupt at any boundary: the next writer replays `recoverJournal` idempotently.
 */
export const executeJournaledCommit = async (
  paths: HomePaths,
  journal: CommitJournal,
  options: CommitBoundaryOptions = {},
): Promise<void> => {
  await writeJournal(paths.locksDir, journal);
  await options.onBoundary?.("after_journal");

  if (journal.kind === "staged") {
    const tempDir = join(paths.generationsDir, `${journal.targetGeneration}.tmp`);
    const finalDir = join(paths.generationsDir, String(journal.targetGeneration));
    await commitStagedGeneration(paths, {
      generation: journal.targetGeneration,
      tempDir,
      finalDir,
      previous: journal.previousGeneration,
      ...(journal.previousStateJson === undefined
        ? {}
        : { previousStateJson: journal.previousStateJson }),
    });
    await options.onBoundary?.("after_pointer");
  } else {
    await switchCurrentPointer(paths.currentPointer, journal.targetGeneration);
    await options.onBoundary?.("after_pointer");
  }

  await applyPostPointerWrites(paths, journal, options);
};

export interface RecoveryOutcome {
  readonly recovered: boolean;
  readonly action?: "complete" | "discard";
  readonly generation?: number;
}

/**
 * Replays or discards a pending `locks/addons.journal` idempotently under the caller's locks (D3, REQ-INST-12).
 * When the pointer already names the target generation, all post-pointer writes (state, cache, secret deletions)
 * are re-applied. Otherwise only uncommitted staging is removed — never a prior committed rollback target.
 */
export const recoverPendingJournal = async (
  paths: HomePaths,
  options: CommitBoundaryOptions = {},
): Promise<Result<RecoveryOutcome, CliError>> => {
  const loaded = await readJournal(paths.locksDir);
  if (loaded.isErr()) return err(loaded.error);
  const journal = loaded.value;
  if (journal === undefined) return ok({ recovered: false });

  const current = await readCurrentGeneration(paths.currentPointer);
  const resolution = resolveJournal(current, journal.targetGeneration, journal.kind);

  if (resolution.action === "complete") {
    if (journal.removeSecrets.length > 0 && !options.secretsLockHeld) {
      const metadata: LockMetadata = options.lockMetadata ?? {
        pid: 0,
        hostname: "host",
        startedAt: "1970-01-01T00:00:00.000Z",
        command: "journal-recovery",
      };
      const lockOpts =
        options.filesystemSafe === undefined ? {} : { filesystemSafe: options.filesystemSafe };
      const secretsLock = await takeResourceLocks(paths.locksDir, ["secrets"], metadata, lockOpts);
      if (secretsLock.isErr()) return err(secretsLock.error);
      try {
        await applyPostPointerWrites(paths, journal, options);
      } finally {
        await secretsLock.value.release().catch(() => undefined);
      }
      return ok({ recovered: true, action: "complete", generation: resolution.generation });
    }
    await applyPostPointerWrites(paths, journal, options);
    return ok({ recovered: true, action: "complete", generation: resolution.generation });
  }

  // Pointer did not move to target: discard uncommitted staging only.
  await removeStagedGeneration(join(paths.generationsDir, `${resolution.generation}.tmp`));
  if (resolution.removeTarget) {
    await removeStagedGeneration(join(paths.generationsDir, String(resolution.generation)));
  }
  await removeJournal(paths.locksDir);
  await options.onBoundary?.("after_journal_delete");
  return ok({ recovered: true, action: "discard", generation: resolution.generation });
};
