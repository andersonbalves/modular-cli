import { join } from "node:path";
import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import {
  CACHE_SCHEMA_VERSION,
  decodeCache,
  type CacheEntry,
  type ManifestCache,
} from "../../../../domain/discovery/cache-entry.js";
import { installedPackagesOf } from "../../../../domain/discovery/read-installed.js";
import { decodeState, type AddonStateEntry } from "../../../../domain/home/decode-state.js";
import {
  collectOldGenerations,
  readCurrentGeneration,
  removeStagedGeneration,
  stageGeneration,
  type StagedGeneration,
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
 * Uninstalls an installed addon through a staged generation, removing its state entry,
 * manifest cache entry and secrets while preserving its `config.yaml` section (REQ-INST-10).
 * Acquires `addons` then `secrets` locks in total order (D3, D7).
 */
export const uninstallAddon = async (
  deps: AddonLifecycleDeps,
  packageName: string,
  options: { readonly signal?: AbortSignal } = {},
): Promise<Result<void, CliError>> => {
  const lockOptions =
    deps.filesystemSafe === undefined ? {} : { filesystemSafe: deps.filesystemSafe };
  const lockRes = await takeResourceLocks(
    deps.home.paths.locksDir,
    ["addons", "secrets"],
    deps.lockMetadata("uninstall"),
    lockOptions,
  );
  if (lockRes.isErr()) return err(lockRes.error);
  const lock = lockRes.value;

  let staged: StagedGeneration | undefined;
  const cleanupAndFail = async (error: CliError): Promise<Result<void, CliError>> => {
    if (staged !== undefined) await removeStagedGeneration(staged.tempDir).catch(() => undefined);
    await lock.release().catch(() => undefined);
    return err(error);
  };

  try {
    const recovered = await recoverPendingJournal(deps.home.paths, { secretsLockHeld: true });
    if (recovered.isErr()) return cleanupAndFail(recovered.error);

    const active = await readCurrentGeneration(deps.home.paths.currentPointer);
    const activeDir =
      active === undefined ? undefined : join(deps.home.paths.generationsDir, String(active));
    const activePkgText =
      activeDir === undefined
        ? undefined
        : await deps.home.readText(join(activeDir, "package.json")).match(
            (v) => v,
            () => undefined,
          );
    const activeLockText =
      activeDir === undefined
        ? undefined
        : await deps.home.readText(join(activeDir, "package-lock.json")).match(
            (v) => v,
            () => undefined,
          );
    const installed =
      activeDir !== undefined &&
      parseJsonOrUndefined(activePkgText) !== undefined &&
      parseJsonOrUndefined(activeLockText) !== undefined
        ? installedPackagesOf(
            parseJsonOrUndefined(activePkgText),
            parseJsonOrUndefined(activeLockText),
            join(activeDir, "node_modules"),
          )
        : [];

    if (!installed.some((pkg) => pkg.packageName === packageName)) {
      return cleanupAndFail(
        cliError.notFound("ADDON_NOT_INSTALLED", `O addon ${packageName} não está instalado.`, {
          details: { package: packageName },
        }),
      );
    }

    staged = await stageGeneration(deps.home.paths);
    const uninstalled = await deps.npm.uninstall(staged.tempDir, [packageName], {
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    });
    if (uninstalled.isErr()) return cleanupAndFail(uninstalled.error);

    const stateText = await deps.home.readText(deps.home.paths.addonsStateFile).match(
      (v) => v,
      () => undefined,
    );
    const cacheText = await deps.home.readText(deps.home.paths.manifestCache).match(
      (v) => v,
      () => undefined,
    );
    const currentState = decodeState(stateText, deps.home.paths.addonsStateFile).entries;
    const decodedCache = decodeCache(cacheText);
    const currentCacheEntries: Record<string, CacheEntry> =
      decodedCache.kind === "ok" ? { ...decodedCache.cache.entries } : {};

    const removedCacheEntry = currentCacheEntries[packageName];
    const removeSecrets: string[] = [];
    if (removedCacheEntry?.status === "valid") {
      removeSecrets.push(removedCacheEntry.manifest.id);
    }

    const nextState: Record<string, AddonStateEntry> = { ...currentState };
    delete nextState[packageName];
    delete currentCacheEntries[packageName];

    const desiredCache: ManifestCache = {
      schemaVersion: CACHE_SCHEMA_VERSION,
      cliVersion: deps.cliVersion,
      entries: currentCacheEntries,
    };

    const journal: CommitJournal = {
      schemaVersion: JOURNAL_SCHEMA_VERSION,
      operation: "uninstall",
      kind: "staged",
      targetGeneration: staged.generation,
      ...(staged.previous === undefined ? {} : { previousGeneration: staged.previous }),
      ...(stateText === undefined ? {} : { previousStateJson: stateText }),
      desiredState: nextState,
      desiredCache,
      removeSecrets,
    };

    await executeJournaledCommit(deps.home.paths, journal);

    await collectOldGenerations(
      deps.home.paths,
      staged.generation,
      staged.previous,
      deps.lockMetadata("gc"),
      lockOptions,
    ).catch(() => undefined);

    await lock.release().catch(() => undefined);
    return ok(undefined);
  } catch (cause) {
    return cleanupAndFail(
      cliError.internal("UNEXPECTED_FAILURE", "Falha inesperada ao remover o addon.", { cause }),
    );
  }
};
