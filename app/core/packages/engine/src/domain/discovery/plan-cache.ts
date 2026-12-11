import {
  CACHE_SCHEMA_VERSION,
  keyOf,
  sameKey,
  type CacheEntry,
  type ManifestCache,
} from "./cache-entry.js";
import type { InstalledPackage } from "./reconcile-installed.js";

export interface CachePlan {
  /** Packages whose entry is still valid for the current key. */
  readonly keep: readonly string[];
  /** Packages whose manifest must be imported again (missing or stale entry). */
  readonly rebuild: readonly string[];
  /** Entries of packages that are no longer installed. */
  readonly drop: readonly string[];
}

export interface PlanInput {
  readonly installed: readonly InstalledPackage[];
  /** `undefined` when the file is absent or corrupt: everything is rebuilt. */
  readonly cache: ManifestCache | undefined;
  readonly cliVersion: string;
  /** `MODULAR_CLI_REBUILD_CACHE=1`: rebuild everything. */
  readonly force?: boolean;
}

/**
 * Pure diff between what is installed and what the cache holds (REQ-DISC-03).
 * A different CLI version invalidates every entry once.
 */
export const planCache = ({
  installed,
  cache,
  cliVersion,
  force = false,
}: PlanInput): CachePlan => {
  const usable = cache !== undefined && cache.cliVersion === cliVersion && !force;
  const keep: string[] = [];
  const rebuild: string[] = [];
  for (const pkg of installed) {
    const entry = usable ? cache.entries[pkg.packageName] : undefined;
    if (entry !== undefined && sameKey(entry.key, keyOf(pkg))) keep.push(pkg.packageName);
    else rebuild.push(pkg.packageName);
  }
  const present = new Set(installed.map((pkg) => pkg.packageName));
  const drop = Object.keys(cache?.entries ?? {}).filter((name) => !present.has(name));
  return { keep, rebuild, drop };
};

/** The cache after applying a plan: kept entries plus the freshly built ones. */
export const applyPlan = (
  current: ManifestCache | undefined,
  plan: CachePlan,
  built: Readonly<Record<string, CacheEntry>>,
  cliVersion: string,
): ManifestCache => ({
  schemaVersion: CACHE_SCHEMA_VERSION,
  cliVersion,
  entries: {
    ...Object.fromEntries(
      plan.keep.flatMap((name) => {
        const entry = current?.entries[name];
        return entry === undefined ? [] : [[name, entry] as const];
      }),
    ),
    ...built,
  },
});

/** True when applying the plan changes the file content. */
export const planChangesCache = (plan: CachePlan): boolean =>
  plan.rebuild.length > 0 || plan.drop.length > 0;
