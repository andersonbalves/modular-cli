import { installedPackagesOf, generationOfPointer } from "../discovery/read-installed.js";
import { reconcileInstalled, type InstalledAddon } from "../discovery/reconcile-installed.js";
import { decodeCache, type CacheRead } from "../discovery/cache-entry.js";
import { decodeState, type DecodedState } from "../home/decode-state.js";

/**
 * What one read-only inspection saw (REQ-DIAG-01). A file is its text, or `undefined` when absent; an
 * unreadable file never gets here. Secrets are never part of it.
 */
export interface DiagnosticSnapshot {
  readonly runtime: {
    readonly cliVersion: string;
    readonly sdkVersion: string;
    readonly nodeVersion: string;
    readonly platform: string;
  };
  readonly homePath: string;
  readonly homeExists: boolean;
  /** `node_modules` of the generation the pointer names. */
  readonly nodeModulesDir: string;
  /** The pointer or the journal moved while the files were being read. */
  readonly changed: boolean;
  /** Registries set by `npm_config_*` variables, by scope. */
  readonly envRegistries: Readonly<Record<string, string>>;
  /** The global npm configuration file, when readable. */
  readonly globalNpmrc: string | undefined;
  /** The user's npm configuration file. */
  readonly npmrc: string | undefined;
  readonly files: {
    readonly config: string | undefined;
    readonly state: string | undefined;
    readonly pointer: string | undefined;
    readonly packageJson: string | undefined;
    readonly lockfile: string | undefined;
    readonly cache: string | undefined;
    readonly journal: string | undefined;
  };
}

export type AddonHome =
  | { readonly kind: "none" }
  | { readonly kind: "invalid-pointer" }
  | { readonly kind: "unreadable" }
  | { readonly kind: "read"; readonly installed: readonly InstalledAddon[] };

export interface AssessedHome {
  readonly state: DecodedState;
  readonly addons: AddonHome;
  readonly cache: CacheRead;
}

const parseJson = (text: string | undefined): { readonly value: unknown } | undefined => {
  if (text === undefined) return undefined;
  try {
    return { value: JSON.parse(text) };
  } catch {
    return undefined;
  }
};

const assessAddons = (snapshot: DiagnosticSnapshot, state: DecodedState): AddonHome => {
  const { pointer, packageJson, lockfile } = snapshot.files;
  if (pointer === undefined) return { kind: "none" };
  if (generationOfPointer(pointer) === undefined) return { kind: "invalid-pointer" };
  const manifest = parseJson(packageJson);
  const lock = parseJson(lockfile);
  if (manifest === undefined || lock === undefined) return { kind: "unreadable" };
  const packages = installedPackagesOf(manifest.value, lock.value, snapshot.nodeModulesDir);
  return { kind: "read", installed: reconcileInstalled(packages, state.entries).installed };
};

/** The decoding the boot does, without repairing, importing or writing anything. */
export const assessHome = (snapshot: DiagnosticSnapshot): AssessedHome => {
  const state = decodeState(snapshot.files.state, "state/addons.json");
  return {
    state,
    addons: assessAddons(snapshot, state),
    cache: decodeCache(snapshot.files.cache),
  };
};
