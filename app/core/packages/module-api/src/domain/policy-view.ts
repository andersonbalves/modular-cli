import type { GrantedPermissions, PermissionDeclaration, TrustTier } from "@modular-cli/sdk";

/** Where an installed addon came from (GLOSSARY: Origin). */
export type AddonOrigin = "registry" | "tarball" | "local";

/** Upper bound of the permissions a source may ever receive. */
export interface PermissionCeiling {
  readonly auth: boolean;
  readonly env: readonly string[];
  /** Executable names the source may start; the single entry `"*"` allows any valid name. */
  readonly spawn: readonly string[];
}

export interface PolicyModuleView {
  readonly packageName: string;
  readonly ceiling: PermissionCeiling;
}

export interface CatalogEntryView {
  readonly packageName: string;
  readonly label: string;
  readonly category: string;
  readonly summary: string;
  readonly builtin: boolean;
  readonly ceiling: PermissionCeiling;
}

/** What is known about a package before or after installing it. */
export interface PackageDescription {
  readonly packageName: string;
  readonly origin: AddonOrigin;
  /** Host of the lockfile `resolved` URL (absent for tarball and local origins). */
  readonly resolvedHost?: string;
  readonly declared: PermissionDeclaration;
  /** Environment variables the user granted (only meaningful for community addons). */
  readonly grantedEnv?: readonly string[];
  /** Executables the user granted (only meaningful for community addons). */
  readonly grantedSpawn?: readonly string[];
}

export interface PermissionEvaluation {
  readonly trustTier: TrustTier;
  readonly effective: GrantedPermissions;
  /** Declared permissions that exceed the ceiling (audited at run time). */
  readonly aboveCeiling: readonly string[];
}

/** Read-only view of the policy (REQ-MOD-02). */
export interface PolicyView {
  readonly modules: readonly PolicyModuleView[];
  readonly catalog: readonly CatalogEntryView[];
  readonly trustedRegistries: readonly string[];
  readonly allowAddonInstall: boolean;
  readonly allowCommunityAddons: boolean;
  readonly communityCeiling: PermissionCeiling;
  readonly telemetry: {
    /** Security audit events are exported even when the user disables usage telemetry. */
    readonly auditAlwaysOn: boolean;
  };
  /** Pure query: the trust tier and effective permissions the host would compute for `description`. */
  evaluate(description: PackageDescription): PermissionEvaluation;
}
