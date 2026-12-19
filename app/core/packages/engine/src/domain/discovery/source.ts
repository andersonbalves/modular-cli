import type { AddonOrigin } from "@modular-cli/module-api";
import type { GrantedPermissions, PermissionDeclaration, TrustTier } from "@modular-cli/sdk";
import { warning, type HostWarning } from "../home/warnings.js";
import {
  computeTrust,
  hostOfResolved,
  findCatalogEntry,
  findModule,
} from "../policy/compute-trust.js";
import { effectivePermissions } from "../policy/effective-permissions.js";
import type { Policy } from "../policy/policy.js";
import type { CacheEntry, ManifestData } from "./cache-entry.js";
import type { InstalledAddon } from "./reconcile-installed.js";

export type SourceKind = "module" | "builtin" | "installed" | "dev";

/** Where a command comes from, with everything the host decided about it. */
export interface CommandSource {
  readonly kind: SourceKind;
  readonly packageName: string;
  readonly addonId: string;
  /** Absent for code that ships in the CLI release. */
  readonly origin?: AddonOrigin;
  readonly trustTier: TrustTier;
  readonly declared: PermissionDeclaration;
  readonly grantedEnv?: readonly string[];
  readonly grantedSpawn?: readonly string[];
  readonly effective: GrantedPermissions;
  /** Declared permissions above the ceiling (audited when the source runs). */
  readonly aboveCeiling: readonly string[];
  readonly manifest: ManifestData;
  /** Package directory to import from; absent for the CLI release. */
  readonly directory?: string;
  /** Resolved version, for installed packages. */
  readonly version?: string;
  readonly enabled: boolean;
  readonly installedAt?: string;
  readonly installSource?: string;
  readonly cache:
    | { readonly status: "valid" }
    | { readonly status: "invalid"; readonly errorCode: string };
}

/** A development directory after the boot imported and validated it. */
export interface DevAddon {
  readonly directory: string;
  readonly packageName: string;
  readonly outcome: { readonly manifest: ManifestData } | { readonly errorCode: string };
}

export interface SourceInput {
  readonly policy: Policy;
  /** Manifest data of modules and built-in addons, generated at build time (keyed by package). */
  readonly builtinManifests: Readonly<Record<string, ManifestData>>;
  readonly installed: readonly InstalledAddon[];
  readonly cacheEntries: Readonly<Record<string, CacheEntry>>;
  readonly devAddons: readonly DevAddon[];
  /** True when `MODULAR_CLI_DEV_ADDONS` named at least one directory. */
  readonly devRequested: boolean;
}

export interface Sources {
  /** Ordered: modules, built-ins, installed, development directories (REQ-DISC-01). */
  readonly sources: readonly CommandSource[];
  /** Installed addons for administration reads: includes disabled and invalid ones. */
  readonly installedViews: readonly CommandSource[];
  readonly warnings: readonly HostWarning[];
}

const releaseSource = (
  policy: Policy,
  kind: "module" | "builtin",
  packageName: string,
  manifest: ManifestData,
): CommandSource => {
  const { effective, aboveCeiling } = effectivePermissions(policy, {
    packageName,
    trustTier: "builtin",
    origin: "registry",
    declared: manifest.permissions,
    grantedEnv: [],
    grantedSpawn: [],
  });
  return {
    kind,
    packageName,
    addonId: manifest.id,
    trustTier: "builtin",
    declared: manifest.permissions,
    effective,
    aboveCeiling,
    manifest,
    enabled: true,
    cache: { status: "valid" },
  };
};

const communitySource = (
  policy: Policy,
  base: Pick<CommandSource, "kind" | "packageName" | "directory">,
  origin: AddonOrigin,
  manifest: ManifestData,
  grantedEnv: readonly string[],
  grantedSpawn: readonly string[],
): CommandSource => {
  const { effective, aboveCeiling } = effectivePermissions(policy, {
    packageName: base.packageName,
    trustTier: "community",
    origin,
    declared: manifest.permissions,
    grantedEnv,
    grantedSpawn,
  });
  return {
    ...base,
    addonId: manifest.id,
    origin,
    trustTier: "community",
    declared: manifest.permissions,
    effective,
    aboveCeiling,
    manifest,
    enabled: true,
    cache: { status: "valid" },
  };
};

const EMPTY_MANIFEST: ManifestData = {
  id: "",
  apiVersion: 1,
  description: "",
  commands: [],
  permissions: {},
  configFields: [],
};

/** Builds every command source in discovery order and the warnings about what was skipped. */
export const buildSources = (input: SourceInput): Sources => {
  const { policy } = input;
  const warnings: HostWarning[] = [];
  const sources: CommandSource[] = [];

  for (const module of policy.modules) {
    const manifest = input.builtinManifests[module.packageName];
    if (manifest !== undefined)
      sources.push(releaseSource(policy, "module", module.packageName, manifest));
  }
  for (const entry of policy.catalog) {
    const manifest = input.builtinManifests[entry.packageName];
    if (entry.builtin && manifest !== undefined) {
      sources.push(releaseSource(policy, "builtin", entry.packageName, manifest));
    }
  }

  const installedViews: CommandSource[] = [];
  for (const addon of input.installed) {
    const cached = input.cacheEntries[addon.packageName];
    const trustTier = computeTrust(policy, {
      packageName: addon.packageName,
      fromRelease: false,
      origin: addon.origin,
      resolvedHost: hostOfResolved(addon.resolved),
    });
    const manifest = cached?.status === "valid" ? cached.manifest : EMPTY_MANIFEST;
    const { effective, aboveCeiling } = effectivePermissions(policy, {
      packageName: addon.packageName,
      trustTier,
      origin: addon.origin,
      declared: manifest.permissions,
      grantedEnv: addon.grantedEnv,
      grantedSpawn: addon.grantedSpawn,
    });
    const view: CommandSource = {
      kind: "installed",
      packageName: addon.packageName,
      addonId: manifest.id,
      origin: addon.origin,
      trustTier,
      declared: manifest.permissions,
      grantedEnv: addon.grantedEnv,
      grantedSpawn: addon.grantedSpawn,
      effective,
      aboveCeiling,
      manifest,
      directory: addon.directory,
      version: addon.version,
      enabled: addon.enabled,
      ...(addon.installedAt === undefined ? {} : { installedAt: addon.installedAt }),
      ...(addon.source === undefined ? {} : { installSource: addon.source }),
      cache:
        cached === undefined
          ? { status: "invalid", errorCode: "ADDON_LOAD_FAILED" }
          : cached.status === "valid"
            ? { status: "valid" }
            : { status: "invalid", errorCode: cached.error },
    };
    installedViews.push(view);
    if (!addon.enabled) continue;
    if (view.cache.status === "invalid") {
      warnings.push(
        warning(
          "ADDON_SKIPPED",
          `Addon ${addon.packageName} ignorado (${view.cache.errorCode}). Reinstale ou atualize o addon.`,
        ),
      );
    } else if (trustTier === "community" && !policy.allowCommunityAddons) {
      warnings.push(
        warning(
          "ADDON_BLOCKED",
          `Addon ${addon.packageName} ignorado: a política da CLI não permite addons da comunidade.`,
        ),
      );
    } else {
      sources.push(view);
    }
  }

  if (input.devRequested && !policy.allowCommunityAddons) {
    warnings.push(
      warning(
        "DEV_ADDONS_IGNORED",
        "MODULAR_CLI_DEV_ADDONS ignorado: a política da CLI não permite addons da comunidade.",
      ),
    );
  } else {
    for (const dev of input.devAddons) {
      if ("errorCode" in dev.outcome) {
        warnings.push(
          warning(
            "ADDON_SKIPPED",
            `Diretório de desenvolvimento ${dev.directory} ignorado (${dev.outcome.errorCode}).`,
          ),
        );
        continue;
      }
      sources.push(
        communitySource(
          policy,
          { kind: "dev", packageName: dev.packageName, directory: dev.directory },
          "local",
          dev.outcome.manifest,
          [],
          [],
        ),
      );
    }
  }
  return { sources, installedViews, warnings };
};

/** Whether this package is one the policy lists as a module (loaded from the release only). */
export const isPolicyModule = (policy: Policy, packageName: string): boolean =>
  findModule(policy, packageName) !== undefined;

export const isCatalogPackage = (policy: Policy, packageName: string): boolean =>
  findCatalogEntry(policy, packageName) !== undefined;
