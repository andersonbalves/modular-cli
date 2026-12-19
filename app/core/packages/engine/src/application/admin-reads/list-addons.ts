import { ok, type CliError, type Result } from "@modular-cli/sdk";
import type { InstalledAddonView } from "@modular-cli/module-api";
import type { CommandSource } from "../../domain/discovery/source.js";

const viewOf = (source: CommandSource): InstalledAddonView => ({
  packageName: source.packageName,
  version: source.version ?? "",
  origin: source.origin ?? "registry",
  ...(source.installSource === undefined ? {} : { source: source.installSource }),
  trustTier: source.trustTier,
  enabled: source.enabled,
  ...(source.installedAt === undefined ? {} : { installedAt: source.installedAt }),
  declared: source.declared,
  granted: { env: [...(source.grantedEnv ?? [])], spawn: [...(source.grantedSpawn ?? [])] },
  effective: source.effective,
  cache: source.cache,
});

/** Every installed addon, valid or not, in boot order (REQ-MOD-03). Pure projection. */
export const listAddons = (
  installed: readonly CommandSource[],
): Result<readonly InstalledAddonView[], CliError> => ok(installed.map(viewOf));
