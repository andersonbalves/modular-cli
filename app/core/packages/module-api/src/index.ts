// Public entry of @modular-cli/module-api: privileged contract only (types and constants).
export type {
  AddonAdminPort,
  CacheStatus,
  InstallRequest,
  InstalledAddonView,
} from "./domain/addon-admin-port.js";
export type { ModuleContext } from "./domain/module-context.js";
export type {
  AddonOrigin,
  CatalogEntryView,
  PackageDescription,
  PermissionCeiling,
  PermissionEvaluation,
  PolicyModuleView,
  PolicyView,
} from "./domain/policy-view.js";
export {
  MASKED_SECRET,
  type AddonSettingEntry,
  type AddonSettingsView,
  type CliSettingsView,
  type SettingValue,
  type SettingsAdminPort,
} from "./domain/settings-admin-port.js";
