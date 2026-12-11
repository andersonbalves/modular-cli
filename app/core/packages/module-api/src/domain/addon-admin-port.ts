import type {
  CliError,
  GrantedPermissions,
  PermissionDeclaration,
  Result,
  ResultAsync,
  TrustTier,
} from "@modular-cli/sdk";
import type { AddonOrigin } from "./policy-view.js";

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
  readonly effective: GrantedPermissions;
  readonly cache: CacheStatus;
}

export interface InstallRequest {
  /** Package name with optional version or dist-tag, or a path to a `.tgz`. */
  readonly spec: string;
}

export interface AddonAdminPort {
  /** Every installed addon, valid or not (REQ-MOD-03). */
  list(): Result<readonly InstalledAddonView[], CliError>;
  /** Write operations: declared here, implemented by `addon-lifecycle` (REQ-MOD-05). */
  install(request: InstallRequest): ResultAsync<InstalledAddonView, CliError>;
  update(packageName: string): ResultAsync<InstalledAddonView, CliError>;
  uninstall(packageName: string): ResultAsync<void, CliError>;
  setEnabled(packageName: string, enabled: boolean): ResultAsync<void, CliError>;
  setGrants(
    packageName: string,
    grants: { readonly env: readonly string[] },
  ): ResultAsync<void, CliError>;
}
