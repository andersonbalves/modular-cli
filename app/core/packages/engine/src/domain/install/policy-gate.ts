import { cliError, err, ok, type CliError, type Result, type TrustTier } from "@modular-cli/sdk";
import { findCatalogEntry } from "../policy/compute-trust.js";
import type { Policy } from "../policy/policy.js";
import type { InstallSpec } from "./install-spec.js";

/**
 * Policy gate evaluated BEFORE contacting npm or creating any staging directory (REQ-INST-02).
 */
export const checkPreNpmPolicy = (policy: Policy, spec: InstallSpec): Result<void, CliError> => {
  if (!policy.allowAddonInstall) {
    return err(
      cliError.conflict(
        "ADDON_INSTALL_DISABLED",
        "A instalação de addons está desabilitada pela política da CLI.",
      ),
    );
  }
  if (!policy.allowCommunityAddons) {
    if (spec.kind === "tarball" || findCatalogEntry(policy, spec.name) === undefined) {
      return err(
        cliError.conflict(
          "COMMUNITY_ADDONS_DISABLED",
          "Addons fora do catálogo estão desabilitados pela política da CLI.",
        ),
      );
    }
  }
  return ok(undefined);
};

/**
 * Policy gate evaluated AFTER staging once the lockfile `resolved` host determines actual trust (REQ-INST-02, D9).
 * Prevents a catalog package fetched from an untrusted registry from bypassing `allowCommunityAddons: false`.
 */
export const checkPostStagingPolicy = (
  policy: Policy,
  trustTier: TrustTier,
): Result<void, CliError> => {
  if (trustTier === "community" && !policy.allowCommunityAddons) {
    return err(
      cliError.conflict(
        "COMMUNITY_ADDONS_DISABLED",
        "Addons fora do catálogo estão desabilitados pela política da CLI.",
      ),
    );
  }
  return ok(undefined);
};
