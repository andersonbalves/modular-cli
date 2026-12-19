import type { AddonOrigin } from "@modular-cli/module-api";
import type { AddonStateEntry } from "../home/decode-state.js";
import { warning, type HostWarning } from "../home/warnings.js";

/** A package present in the active addon home generation (package.json confirmed by the lockfile). */
export interface InstalledPackage {
  readonly packageName: string;
  readonly version: string;
  readonly integrity?: string;
  readonly resolved?: string;
  /** Absolute directory of the package inside the generation's `node_modules`. */
  readonly directory: string;
}

/** An installed package joined with what the CLI recorded about it. */
export interface InstalledAddon extends InstalledPackage {
  readonly origin: AddonOrigin;
  readonly enabled: boolean;
  readonly grantedEnv: readonly string[];
  readonly grantedSpawn: readonly string[];
  readonly installedAt?: string;
  readonly source?: string;
}

/** The lockfile `resolved` field tells where the bytes came from: an http(s) URL is a registry. */
export const originOfResolved = (resolved: string | undefined): AddonOrigin =>
  resolved !== undefined && /^https?:\/\//i.test(resolved) ? "registry" : "tarball";

export interface Reconciled {
  readonly installed: readonly InstalledAddon[];
  readonly warnings: readonly HostWarning[];
}

/**
 * Joins the lockfile view with `state/addons.json` (REQ-DISC-07). A package without state is enabled
 * without grants; state without a package is ignored with a warning.
 */
export const reconcileInstalled = (
  packages: readonly InstalledPackage[],
  state: Readonly<Record<string, AddonStateEntry>>,
): Reconciled => {
  const installed = packages.map((pkg): InstalledAddon => {
    const entry = state[pkg.packageName];
    return {
      ...pkg,
      origin: originOfResolved(pkg.resolved),
      enabled: entry?.enabled ?? true,
      grantedEnv: entry?.grants.env ?? [],
      grantedSpawn: entry?.grants.spawn ?? [],
      ...(entry?.installedAt === undefined ? {} : { installedAt: entry.installedAt }),
      ...(entry?.source === undefined ? {} : { source: entry.source }),
    };
  });
  const present = new Set(packages.map((pkg) => pkg.packageName));
  const warnings = Object.keys(state)
    .filter((name) => !present.has(name))
    .map((name) =>
      warning(
        "STATE_ORPHAN",
        `state/addons.json lista ${name}, que não está instalado (ignorado).`,
      ),
    );
  return { installed, warnings };
};
