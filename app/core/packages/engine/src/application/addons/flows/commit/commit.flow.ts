import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import type { InstalledAddonView } from "@modular-cli/module-api";
import {
  CACHE_SCHEMA_VERSION,
  decodeCache,
  type CacheEntry,
  type ManifestCache,
} from "../../../../domain/discovery/cache-entry.js";
import { decodeState, type AddonStateEntry } from "../../../../domain/home/decode-state.js";
import { JOURNAL_SCHEMA_VERSION } from "../../../../domain/home/journal-shape.js";
import { decideConsent } from "../../../../domain/install/decide-consent.js";
import { findCatalogEntry } from "../../../../domain/policy/compute-trust.js";
import { effectivePermissions } from "../../../../domain/policy/effective-permissions.js";
import type { CommitJournal } from "../../../../adapters/outbound/filesystem/journal-store.js";
import { abortPrepared } from "../../abort-prepared.js";
import type { CommitBoundaryOptions } from "../../journal-recovery.js";
import type { AddonLifecycleDeps, PreparedAddonTransaction } from "../prepare/prepare.flow.js";

export interface CommitConsentOptions {
  readonly trust?: boolean;
  readonly grantEnv?: readonly string[];
  readonly grantSpawn?: readonly string[];
  readonly interactive?: boolean;
  readonly accepted?: boolean;
  readonly boundaryOptions?: CommitBoundaryOptions;
}

/**
 * Commits a prepared install or update transaction: evaluates consent, writes the commit journal,
 * switches `addons/current`, persists state and manifest cache, runs allowlisted `npm rebuild`
 * for official addons (keeping the commit if rebuild fails), and collects unleased old generations (D3, D5, D8).
 */
export const commitPrepared = async (
  deps: AddonLifecycleDeps,
  prepared: PreparedAddonTransaction,
  consent: CommitConsentOptions = {},
): Promise<Result<readonly InstalledAddonView[], CliError>> => {
  const grantedByPackage = new Map<string, readonly string[]>();
  const grantedSpawnByPackage = new Map<string, readonly string[]>();

  for (const item of prepared.items) {
    const decision = decideConsent({
      packageName: item.packageName,
      tier: item.trustTier,
      declared: item.declared,
      ceiling: item.ceiling,
      previous: item.existingGrant,
      previousSpawn: item.existingSpawnGrant,
      trust: consent.trust ?? false,
      grantEnv: consent.grantEnv ?? [],
      grantSpawn: consent.grantSpawn ?? [],
      ...(consent.interactive
        ? {
            answer: {
              accepted: consent.accepted ?? false,
              env: consent.grantEnv ?? [],
              spawn: consent.grantSpawn ?? [],
            },
          }
        : {}),
    });
    if (decision.isErr()) {
      await abortPrepared(prepared);
      return err(decision.error);
    }
    grantedByPackage.set(item.packageName, decision.value.env);
    grantedSpawnByPackage.set(item.packageName, decision.value.spawn);
  }

  try {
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

    const nextState: Record<string, AddonStateEntry> = { ...currentState };
    const installedAt = deps.now();
    const views: InstalledAddonView[] = [];

    for (const item of prepared.items) {
      const grantedEnv = grantedByPackage.get(item.packageName) ?? [];
      const grantedSpawn = grantedSpawnByPackage.get(item.packageName) ?? [];
      const existing = currentState[item.packageName];
      nextState[item.packageName] = {
        enabled: existing?.enabled ?? true,
        origin: item.origin,
        ...(item.source === undefined ? {} : { source: item.source }),
        ...(item.selector === undefined ? {} : { selector: item.selector }),
        installedAt,
        grants: { env: [...grantedEnv], spawn: [...grantedSpawn] },
      };
      currentCacheEntries[item.packageName] = {
        key: item.cacheKey,
        status: "valid",
        manifest: item.manifest,
      };
      const perms = effectivePermissions(deps.policy, {
        packageName: item.packageName,
        trustTier: item.trustTier,
        origin: item.origin,
        declared: item.declared,
        grantedEnv,
        grantedSpawn,
      });
      views.push({
        packageName: item.packageName,
        version: item.version,
        origin: item.origin,
        ...(item.source === undefined ? {} : { source: item.source }),
        trustTier: item.trustTier,
        enabled: existing?.enabled ?? true,
        installedAt,
        declared: item.declared,
        effective: perms.effective,
        cache: { status: "valid" },
      });
    }

    const desiredCache: ManifestCache = {
      schemaVersion: CACHE_SCHEMA_VERSION,
      cliVersion: deps.cliVersion,
      entries: currentCacheEntries,
    };

    const journal: CommitJournal = {
      schemaVersion: JOURNAL_SCHEMA_VERSION,
      operation: prepared.operation,
      kind: "staged",
      targetGeneration: prepared.staged.generation,
      ...(prepared.staged.previous === undefined
        ? {}
        : { previousGeneration: prepared.staged.previous }),
      ...(stateText === undefined ? {} : { previousStateJson: stateText }),
      desiredState: nextState,
      desiredCache,
      removeSecrets: [],
    };

    await deps.store.commit(journal, consent.boundaryOptions);

    // Post-commit allowlisted install scripts for official addons only (D5, REQ-INST-06).
    let rebuildError: CliError | undefined;
    for (const item of prepared.items) {
      if (item.trustTier !== "official") continue;
      const catalogEntry = findCatalogEntry(deps.policy, item.packageName);
      if (catalogEntry === undefined || catalogEntry.installScripts.length === 0) continue;
      const rebuilt = await deps.npm.rebuild(prepared.staged.finalDir, catalogEntry.installScripts);
      if (rebuilt.isErr()) {
        const names = catalogEntry.installScripts.join(", ");
        rebuildError = cliError.internal(
          "INSTALL_SCRIPTS_FAILED",
          `Os scripts de instalação de ${names} falharam.`,
          {
            hint: "Use modular-cli addon rollback.",
            details: { packages: names },
            cause: rebuilt.error,
          },
        );
        break;
      }
    }

    const gcOptions =
      deps.filesystemSafe === undefined ? {} : { filesystemSafe: deps.filesystemSafe };
    await deps.store
      .collect(
        prepared.staged.generation,
        prepared.staged.previous,
        deps.lockMetadata("gc"),
        gcOptions,
      )
      .catch(() => undefined);

    await prepared.lock.release().catch(() => undefined);
    return rebuildError !== undefined ? err(rebuildError) : ok(views);
  } catch (cause) {
    await prepared.lock.release().catch(() => undefined);
    return err(
      cliError.internal("UNEXPECTED_FAILURE", "Falha inesperada ao confirmar a operação.", {
        cause,
      }),
    );
  }
};
