import type { GrantedPermissions, PermissionDeclaration } from "@modular-cli/sdk";
import type { TrustTier } from "@modular-cli/sdk";
import type { AddonOrigin } from "@modular-cli/module-api";
import { findCatalogEntry, findModule } from "./compute-trust.js";
import {
  ceilingAllowsEnv,
  ceilingAllowsSpawn,
  type PermissionCeiling,
  type Policy,
} from "./policy.js";

export interface PermissionInput {
  readonly packageName: string;
  readonly trustTier: TrustTier;
  readonly origin: AddonOrigin;
  readonly declared: PermissionDeclaration;
  /** Environment variables granted by the user (only community addons need and use them). */
  readonly grantedEnv: readonly string[];
  /** Executables the user granted (only community addons need and use them). */
  readonly grantedSpawn: readonly string[];
}

export interface PermissionResult {
  readonly effective: GrantedPermissions;
  /** Declared permissions above the ceiling: `"auth"`, environment variable names and executable names. */
  readonly aboveCeiling: readonly string[];
}

const NO_PERMISSIONS: PermissionCeiling = { auth: false, env: [], spawn: [] };

/** The ceiling that applies to a package given its trust tier. */
export const ceilingFor = (
  policy: Policy,
  input: Pick<PermissionInput, "packageName" | "trustTier">,
): PermissionCeiling => {
  if (input.trustTier === "community") return policy.communityCeiling;
  const owner =
    findModule(policy, input.packageName) ?? findCatalogEntry(policy, input.packageName);
  return owner?.ceiling ?? NO_PERMISSIONS;
};

const unique = (values: readonly string[]): string[] => [...new Set(values)];

/**
 * Effective permissions: declared ∩ ceiling (∩ user grant for community), REQ-POL-04.
 * Total and pure; the result is always a subset of the declaration and of the ceiling.
 */
export const effectivePermissions = (policy: Policy, input: PermissionInput): PermissionResult => {
  const ceiling = ceilingFor(policy, input);
  const community = input.trustTier === "community";
  // A development directory is the developer's own consent: no grant is needed (REQ-POL-04).
  const needsGrant = community && input.origin !== "local";
  const declaredEnv = unique(input.declared.env ?? []);
  const declaredSpawn = unique(input.declared.spawn ?? []);
  const declaredAuth = input.declared.auth === true;

  // `auth` is never available to community addons nor to tarball and development installs.
  const authAllowed =
    ceiling.auth && !community && input.origin !== "tarball" && input.origin !== "local";
  const env = declaredEnv.filter(
    (name) => ceilingAllowsEnv(ceiling, name) && (!needsGrant || input.grantedEnv.includes(name)),
  );
  const spawn = declaredSpawn.filter(
    (name) =>
      ceilingAllowsSpawn(ceiling, name) && (!needsGrant || input.grantedSpawn.includes(name)),
  );
  const aboveCeiling = [
    ...(declaredAuth && !ceiling.auth ? ["auth"] : []),
    ...declaredEnv.filter((name) => !ceilingAllowsEnv(ceiling, name)),
    ...declaredSpawn.filter((name) => !ceilingAllowsSpawn(ceiling, name)),
  ];
  return { effective: { auth: declaredAuth && authAllowed, env, spawn }, aboveCeiling };
};
