import type { AddonContext } from "@modular-cli/sdk";
import type { ModuleContext } from "@modular-cli/module-api";
import { createAddonAdmin } from "./list-addons.js";
import { createPolicyView } from "./policy-view.js";
import { createSettingsAdmin } from "./settings-view.js";
import type { BootResult } from "../boot/boot.flow.js";

/** The module context: the addon context plus the administration ports (REQ-MOD-01). */
export const buildModuleContext = (
  base: AddonContext,
  moduleId: string,
  boot: BootResult,
): ModuleContext => ({
  ...base,
  moduleId,
  addons: createAddonAdmin(boot.installedViews),
  settings: createSettingsAdmin({
    configPath: boot.paths.configFile,
    settings: boot.settings,
    addonSections: boot.addonSections,
    secrets: boot.secrets,
    sources: [...boot.sources, ...boot.installedViews],
  }),
  policy: createPolicyView(boot.policy),
});
