// Public entry of @modular-cli/module-api: privileged contract only (types and constants).
export type {
  AddonAdminPort,
  CacheStatus,
  ConsentAnswer,
  ConsentPreview,
  InstallRequest,
  InstalledAddonView,
  PreparedOperation,
  UpdateOptions,
} from "./domain/addon-admin-port.js";
export type {
  InstallationPort,
  InstallationStatus,
  UpdateRequest,
} from "./domain/installation-port.js";
export type { ModuleContext, ModuleHeadlessContext } from "./domain/module-context.js";
export type { HostQuery, HostQueryPort } from "./domain/host-query-port.js";
export type { SessionPort, SessionInfo, SessionStatus } from "./domain/session-port.js";
export type {
  AddonOrigin,
  CatalogEntryView,
  PackageDescription,
  PermissionCeiling,
  PermissionEvaluation,
  PolicyModuleView,
  PolicyView,
} from "./domain/policy-view.js";
export type { ScaffoldFile, ScaffoldPort } from "./domain/scaffold-port.js";
export {
  MASKED_SECRET,
  type AddonSettingEntry,
  type AddonSettingsView,
  type CliSettingSourceEntry,
  type CliSettingsView,
  type ResetCliSettingsResult,
  type SettingValue,
  type SettingsAdminPort,
} from "./domain/settings-admin-port.js";
