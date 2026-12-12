import type { GrantedPermissions, PermissionDeclaration } from "@modular-cli/sdk";
import type { TrustTier } from "@modular-cli/sdk";
import type { AddonOrigin } from "@modular-cli/module-api";
import { findCatalogEntry, findModule } from "./compute-trust.js";
import { ceilingAllowsEnv, type PermissionCeiling, type Policy } from "./policy.js";

export interface PermissionInput {
  readonly packageName: string;
  readonly trustTier: TrustTier;
  readonly origin: AddonOrigin;
  readonly declared: PermissionDeclaration;
  /** Environment variables granted by the user (only community addons need and use them). */
  readonly grantedEnv: readonly string[];
}

export interface PermissionResult {
  readonly effective: GrantedPermissions;
  /** Declared permissions above the ceiling: `"auth"` and/or environment variable names. */
  readonly aboveCeiling: readonly string[];
}

const NO_PERMISSIONS: PermissionCeiling = { auth: false, env: [] };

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
  const declaredEnv = unique(input.declared.env ?? []);
  const declaredAuth = input.declared.auth === true;

  // `auth` is never available to community addons nor to tarball installs, whatever the grant says.
  const authAllowed = ceiling.auth && !community && input.origin !== "tarball";
  const env = declaredEnv.filter(
    (name) => ceilingAllowsEnv(ceiling, name) && (!community || input.grantedEnv.includes(name)),
  );
  const aboveCeiling = [
    ...(declaredAuth && !ceiling.auth ? ["auth"] : []),
    ...declaredEnv.filter((name) => !ceilingAllowsEnv(ceiling, name)),
  ];
  return { effective: { auth: declaredAuth && authAllowed, env }, aboveCeiling };
};
