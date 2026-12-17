import { join } from "node:path";
import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import {
  CACHE_SCHEMA_VERSION,
  entryOfOutcome,
  keyOf,
  type CacheEntry,
  type ManifestCache,
} from "../../../../domain/discovery/cache-entry.js";
import { installedPackagesOf } from "../../../../domain/discovery/read-installed.js";
import { decodeState } from "../../../../domain/home/decode-state.js";
import {
  findRollbackTarget,
  readCurrentGeneration,
} from "../../../../adapters/outbound/filesystem/generations-fs.js";
import {
  JOURNAL_SCHEMA_VERSION,
  type CommitJournal,
} from "../../../../adapters/outbound/filesystem/journal-store.js";
import { takeResourceLocks } from "../../../../adapters/outbound/filesystem/lock-file.js";
import { executeJournaledCommit, recoverPendingJournal } from "../../journal-recovery.js";
import type { AddonLifecycleDeps } from "../prepare/prepare.flow.js";

const parseJsonOrUndefined = (text: string | undefined): unknown => {
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/**
 * Rolls `addons/current` back to the previous generation, restores its `state-before.json` snapshot,
 * and rebuilds its manifest cache entries (REQ-INST-11).
 */
export const rollbackAddon = async (
  deps: AddonLifecycleDeps,
): Promise<Result<{ readonly generation: number }, CliError>> => {
  const lockOptions =
    deps.filesystemSafe === undefined ? {} : { filesystemSafe: deps.filesystemSafe };
  const lockRes = await takeResourceLocks(
    deps.home.paths.locksDir,
    ["addons"],
    deps.lockMetadata("rollback"),
    lockOptions,
  );
  if (lockRes.isErr()) return err(lockRes.error);
  const lock = lockRes.value;

  try {
    const recovered = await recoverPendingJournal(deps.home.paths);
    if (recovered.isErr()) {
      await lock.release().catch(() => undefined);
      return err(recovered.error);
    }

    const active = await readCurrentGeneration(deps.home.paths.currentPointer);
    const target = await findRollbackTarget(deps.home.paths.generationsDir, active);
    if (target === undefined) {
      await lock.release().catch(() => undefined);
      return err(
        cliError.notFound("NO_ROLLBACK_AVAILABLE", "Não há versão anterior para restaurar."),
      );
    }

    const desiredState = decodeState(target.stateSnapshot, "state-before.json").entries;
    const targetDir = join(deps.home.paths.generationsDir, String(target.generation));
    const pkgText = await deps.home.readText(join(targetDir, "package.json")).match(
      (v) => v,
      () => undefined,
    );
    const lockText = await deps.home.readText(join(targetDir, "package-lock.json")).match(
      (v) => v,
      () => undefined,
    );
    const packages =
      parseJsonOrUndefined(pkgText) !== undefined && parseJsonOrUndefined(lockText) !== undefined
        ? installedPackagesOf(
            parseJsonOrUndefined(pkgText),
            parseJsonOrUndefined(lockText),
            join(targetDir, "node_modules"),
          )
        : [];

    const cacheEntries: Record<string, CacheEntry> = {};
    for (const pkg of packages) {
      const inspected = await deps.inspector.inspect({
        generationDir: targetDir,
        packageDir: pkg.directory,
        packageName: pkg.packageName,
      });
      cacheEntries[pkg.packageName] = inspected.isOk()
        ? { key: keyOf(pkg), status: "valid", manifest: inspected.value }
        : entryOfOutcome(keyOf(pkg), { error: inspected.error });
    }

    const desiredCache: ManifestCache = {
      schemaVersion: CACHE_SCHEMA_VERSION,
      cliVersion: deps.cliVersion,
      entries: cacheEntries,
    };

    const journal: CommitJournal = {
      schemaVersion: JOURNAL_SCHEMA_VERSION,
      operation: "rollback",
      kind: "rollback",
      targetGeneration: target.generation,
      ...(active === undefined ? {} : { previousGeneration: active }),
      desiredState,
      desiredCache,
      removeSecrets: [],
    };

    await executeJournaledCommit(deps.home.paths, journal);
    await lock.release().catch(() => undefined);
    return ok({ generation: target.generation });
  } catch (cause) {
    await lock.release().catch(() => undefined);
    return err(
      cliError.internal("UNEXPECTED_FAILURE", "Falha inesperada ao restaurar a versão anterior.", {
        cause,
      }),
    );
  }
};
