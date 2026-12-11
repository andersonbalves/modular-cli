import type { CliError, Result, ResultAsync } from "@modular-cli/sdk";

export interface CliSettingsView {
  readonly theme: string;
  readonly telemetryEnabled: boolean;
  readonly showFarewell: boolean;
}

export type SettingValue = string | number | boolean;

export interface AddonSettingEntry {
  readonly key: string;
  readonly secret: boolean;
  /** Plain value, or `"********"` when `secret` is true. */
  readonly value: SettingValue | undefined;
}

export interface AddonSettingsView {
  readonly addonId: string;
  readonly entries: readonly AddonSettingEntry[];
}

export const MASKED_SECRET = "********";

export interface SettingsAdminPort {
  /** Absolute path of `config.yaml` (it may not exist). */
  readonly configPath: string;
  cli(): CliSettingsView;
  /** Raw per-addon sections of `config.yaml`, secrets excluded. */
  addonSections(): Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  addonView(addonId: string): Result<AddonSettingsView, CliError>;
  /** Write operations: declared here, implemented by `addon-lifecycle` (REQ-MOD-05). */
  setCliSetting(key: keyof CliSettingsView, value: SettingValue): ResultAsync<void, CliError>;
  setAddonSetting(addonId: string, key: string, value: SettingValue): ResultAsync<void, CliError>;
}
