import type {
  CliError,
  GrantedPermissions,
  PermissionDeclaration,
  Result,
  ResultAsync,
  TrustTier,
} from "@modular-cli/sdk";
import type { AddonOrigin, PermissionCeiling } from "./policy-view.js";

export type CacheStatus =
  | { readonly status: "valid" }
  | { readonly status: "invalid"; readonly errorCode: string };

export interface InstalledAddonView {
  readonly packageName: string;
  readonly version: string;
  readonly origin: AddonOrigin;
  readonly source?: string;
  readonly trustTier: TrustTier;
  readonly enabled: boolean;
  readonly installedAt?: string;
  readonly declared: PermissionDeclaration;
  readonly granted?: { readonly env: readonly string[]; readonly spawn: readonly string[] };
  readonly effective: GrantedPermissions;
  readonly cache: CacheStatus;
}

export interface InstallRequest {
  /** Package name with optional version or dist-tag, or a path to a `.tgz`. */
  readonly spec: string;
  readonly registry?: string;
  readonly trust?: boolean;
  readonly grantEnv?: readonly string[];
  readonly grantSpawn?: readonly string[];
}

export interface UpdateOptions {
  readonly registry?: string;
  readonly trust?: boolean;
  readonly grantEnv?: readonly string[];
  readonly grantSpawn?: readonly string[];
}

export interface ConsentPreview {
  readonly packageName: string;
  readonly version: string;
  readonly trustTier: TrustTier;
  readonly origin: AddonOrigin;
  readonly resolvedHost?: string;
  readonly declared: PermissionDeclaration;
  readonly effective: GrantedPermissions;
  readonly ceiling: PermissionCeiling;
  readonly existingGrant: readonly string[];
  readonly existingSpawnGrant: readonly string[];
  readonly requiresConsent: boolean;
}

/** Opaque, command-owned, single-use handle returned by `prepareInstall` / `prepareUpdate` (D9, REQ-MOD-05). */
export interface PreparedOperation {
  readonly id: string;
  readonly operation: "install" | "update";
  readonly previews: readonly ConsentPreview[];
}

export interface ConsentAnswer {
  readonly trust?: boolean;
  readonly grantEnv?: readonly string[];
  readonly grantSpawn?: readonly string[];
  readonly interactive?: boolean;
  readonly accepted?: boolean;
}

export interface AddonAdminPort {
  /** Every installed addon, valid or not (REQ-MOD-03). */
  list(): Result<readonly InstalledAddonView[], CliError>;
  /** Two-phase staged preparation (D9, REQ-MOD-05). */
  prepareInstall(request: InstallRequest): ResultAsync<PreparedOperation, CliError>;
  prepareUpdate(
    packageName?: string,
    options?: UpdateOptions,
  ): ResultAsync<PreparedOperation | null, CliError>;
  commit(
    prepared: PreparedOperation,
    consent?: ConsentAnswer,
  ): ResultAsync<readonly InstalledAddonView[], CliError>;
  abort(prepared: PreparedOperation): ResultAsync<void, CliError>;
  /** Single-call headless write operations (REQ-MOD-05). */
  install(request: InstallRequest): ResultAsync<InstalledAddonView, CliError>;
  update(
    packageName?: string,
    options?: UpdateOptions,
  ): ResultAsync<readonly InstalledAddonView[], CliError>;
  uninstall(packageName: string): ResultAsync<void, CliError>;
  rollback(): ResultAsync<{ readonly generation: number }, CliError>;
  setEnabled(packageName: string, enabled: boolean): ResultAsync<void, CliError>;
  setGrants(
    packageName: string,
    grants: { readonly env: readonly string[]; readonly spawn?: readonly string[] },
  ): ResultAsync<void, CliError>;
}
