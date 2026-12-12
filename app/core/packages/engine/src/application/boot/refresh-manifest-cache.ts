import { ResultAsync, okAsync, validateManifest, type CliError } from "@modular-cli/sdk";
import {
  decodeCache,
  encodeCache,
  entryOfOutcome,
  keyOf,
  type CacheEntry,
  type CacheRead,
  type ManifestCache,
} from "../../domain/discovery/cache-entry.js";
import { applyPlan, planCache, planChangesCache } from "../../domain/discovery/plan-cache.js";
import type { InstalledPackage } from "../../domain/discovery/reconcile-installed.js";
import { warning, type HostWarning } from "../../domain/home/warnings.js";
import type { CliHomePort, ManifestImporterPort } from "../../ports.js";

export interface RefreshCacheInput {
  readonly installed: readonly InstalledPackage[];
  /** Content of `manifest-cache.json`, `undefined` when the file is absent. */
  readonly cacheText: string | undefined;
  readonly cliVersion: string;
  readonly force: boolean;
}

export interface RefreshCacheResult {
  readonly entries: Readonly<Record<string, CacheEntry>>;
  readonly warnings: readonly HostWarning[];
}

const buildEntry = (
  importer: ManifestImporterPort,
  pkg: InstalledPackage,
): ResultAsync<CacheEntry, never> =>
  importer
    .importManifest({ packageName: pkg.packageName, directory: pkg.directory })
    .andThen((raw) => validateManifest(raw).map((manifest) => ({ manifest, raw })))
    .map((validated) => entryOfOutcome(keyOf(pkg), validated))
    .orElse((error: CliError) => okAsync<CacheEntry, never>(entryOfOutcome(keyOf(pkg), { error })));

/**
 * Stage 1 cache step (REQ-DISC-03..05): keeps valid entries, imports only stale packages,
 * validates them with the SDK and rewrites the cache atomically when it changed.
 * Never fails: an unwritable cache only costs a warning.
 */
export const refreshManifestCache = (
  deps: { readonly importer: ManifestImporterPort; readonly home: CliHomePort },
  input: RefreshCacheInput,
): ResultAsync<RefreshCacheResult, never> => {
  const read: CacheRead = decodeCache(input.cacheText);
  const current: ManifestCache | undefined = read.kind === "ok" ? read.cache : undefined;
  const warnings: HostWarning[] =
    read.kind === "corrupt"
      ? [
          warning(
            "CACHE_REBUILT",
            `O cache de manifestos em ${deps.home.paths.manifestCache} estava inválido e foi reconstruído.`,
          ),
        ]
      : [];
  const plan = planCache({
    installed: input.installed,
    cache: current,
    cliVersion: input.cliVersion,
    force: input.force,
  });
  const stale = input.installed.filter((pkg) => plan.rebuild.includes(pkg.packageName));
  return ResultAsync.combine(stale.map((pkg) => buildEntry(deps.importer, pkg)))
    .map((entries) =>
      Object.fromEntries(entries.map((entry, index) => [stale[index]!.packageName, entry])),
    )
    .andThen((built) => {
      const next = applyPlan(current, plan, built, input.cliVersion);
      const needsWrite = planChangesCache(plan) || read.kind !== "ok";
      if (!needsWrite)
        return okAsync<RefreshCacheResult, never>({ entries: next.entries, warnings });
      return deps.home
        .writeAtomic(deps.home.paths.manifestCache, encodeCache(next))
        .map((): RefreshCacheResult => ({ entries: next.entries, warnings }))
        .orElse(() =>
          okAsync<RefreshCacheResult, never>({
            entries: next.entries,
            warnings: [
              ...warnings,
              warning(
                "CACHE_WRITE_FAILED",
                `Não foi possível gravar ${deps.home.paths.manifestCache}; o cache será refeito na próxima execução.`,
              ),
            ],
          }),
        );
    });
};
