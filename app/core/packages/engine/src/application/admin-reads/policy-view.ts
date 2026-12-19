import type { PolicyView } from "@modular-cli/module-api";
import { computeTrust } from "../../domain/policy/compute-trust.js";
import { effectivePermissions } from "../../domain/policy/effective-permissions.js";
import type { Policy } from "../../domain/policy/policy.js";

/** Read-only view of the policy for modules, with the pure trust/permissions query (REQ-MOD-02). */
export const createPolicyView = (policy: Policy): PolicyView => ({
  modules: policy.modules.map((module) => ({
    packageName: module.packageName,
    ceiling: module.ceiling,
  })),
  catalog: policy.catalog.map((entry) => ({
    packageName: entry.packageName,
    label: entry.label,
    category: entry.category,
    summary: entry.summary,
    builtin: entry.builtin,
    ceiling: entry.ceiling,
  })),
  trustedRegistries: [...policy.trustedRegistries],
  allowAddonInstall: policy.allowAddonInstall,
  allowCommunityAddons: policy.allowCommunityAddons,
  communityCeiling: policy.communityCeiling,
  telemetry: { auditAlwaysOn: policy.telemetry.auditAlwaysOn },
  evaluate: (description) => {
    const trustTier = computeTrust(policy, {
      packageName: description.packageName,
      fromRelease: false,
      origin: description.origin,
      resolvedHost: description.resolvedHost,
    });
    const { effective, aboveCeiling } = effectivePermissions(policy, {
      packageName: description.packageName,
      trustTier,
      origin: description.origin,
      declared: description.declared,
      grantedEnv: description.grantedEnv ?? [],
      grantedSpawn: description.grantedSpawn ?? [],
    });
    return { trustTier, effective, aboveCeiling };
  },
});
