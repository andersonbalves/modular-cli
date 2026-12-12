import { ok, type CliError, type Result } from "@modular-cli/sdk";
import type { AddonAdminPort, InstalledAddonView } from "@modular-cli/module-api";
import type { CommandSource } from "../../domain/discovery/source.js";
import { engineErrors } from "../../domain/errors/engine-errors.js";
import { errAsync } from "@modular-cli/sdk";

const viewOf = (source: CommandSource): InstalledAddonView => ({
  packageName: source.packageName,
  version: source.version ?? "",
  origin: source.origin ?? "registry",
  ...(source.installSource === undefined ? {} : { source: source.installSource }),
  trustTier: source.trustTier,
  enabled: source.enabled,
  ...(source.installedAt === undefined ? {} : { installedAt: source.installedAt }),
  declared: source.declared,
  effective: source.effective,
  cache: source.cache,
});

/** Every installed addon, valid or not (REQ-MOD-03). */
export const listAddons = (
  installed: readonly CommandSource[],
): Result<readonly InstalledAddonView[], CliError> => ok(installed.map(viewOf));

/** Administration of installed addons: reads now, writes with `addon-lifecycle` (REQ-MOD-05). */
export const createAddonAdmin = (installed: readonly CommandSource[]): AddonAdminPort => ({
  list: () => listAddons(installed),
  install: () => errAsync(engineErrors.notImplemented()),
  update: () => errAsync(engineErrors.notImplemented()),
  uninstall: () => errAsync(engineErrors.notImplemented()),
  setEnabled: () => errAsync(engineErrors.notImplemented()),
  setGrants: () => errAsync(engineErrors.notImplemented()),
});
