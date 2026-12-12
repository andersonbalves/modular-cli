import type { CliError, Result, ResultAsync } from "@modular-cli/sdk";

export interface CliSettingsView {
  readonly theme: string;
  readonly telemetryEnabled: boolean;
  readonly showFarewell: boolean;
}

export type SettingValue = string | number | boolean;

export interface CliSettingSourceEntry {
  readonly key: string;
  readonly value: SettingValue;
  readonly source: "file" | "default";
}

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

export interface ResetCliSettingsResult {
  readonly backupPath?: string;
}

export const MASKED_SECRET = "********";

export interface SettingsAdminPort {
  /** Absolute path of `config.yaml` (it may not exist). */
  readonly configPath: string;
  cli(): CliSettingsView;
  /** Effective CLI settings with their source (`file` vs `default`) (REQ-CFG-01). */
  cliWithSources(): readonly CliSettingSourceEntry[];
  /** Raw per-addon sections of `config.yaml`, secrets excluded. */
  addonSections(): Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  addonView(addonId: string): Result<AddonSettingsView, CliError>;
  /** Write operations (REQ-MOD-05, REQ-CFG-02..05). */
  setCliSetting(key: string, value: SettingValue): ResultAsync<void, CliError>;
  setAddonSetting(
    addonId: string,
    key: string,
    value: SettingValue,
  ): ResultAsync<{ readonly secret: boolean }, CliError>;
  resetCliSettings(options?: {
    readonly confirmed?: boolean;
  }): ResultAsync<ResetCliSettingsResult, CliError>;
}
