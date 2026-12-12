import { cliError, err, errAsync, ok, type CliError, type Result } from "@modular-cli/sdk";
import {
  MASKED_SECRET,
  type AddonSettingEntry,
  type SettingsAdminPort,
} from "@modular-cli/module-api";
import type { CommandSource } from "../../domain/discovery/source.js";
import { engineErrors } from "../../domain/errors/engine-errors.js";
import type { AddonSections, CliSettings } from "../../domain/home/decode-config.js";
import type { Secrets } from "../../domain/home/decode-secrets.js";

export interface SettingsSnapshot {
  readonly configPath: string;
  readonly settings: CliSettings;
  readonly addonSections: AddonSections;
  readonly secrets: Secrets;
  readonly sources: readonly CommandSource[];
}

const asSetting = (value: unknown): AddonSettingEntry["value"] =>
  typeof value === "string" || typeof value === "number" || typeof value === "boolean"
    ? value
    : undefined;

/** Settings administration: reads now, writes with `addon-lifecycle` (REQ-MOD-04/05). Secrets are masked. */
export const createSettingsAdmin = (snapshot: SettingsSnapshot): SettingsAdminPort => ({
  configPath: snapshot.configPath,
  cli: () => ({ ...snapshot.settings }),
  addonSections: () => snapshot.addonSections,
  addonView: (
    addonId,
  ): Result<
    ReturnType<SettingsAdminPort["addonView"]> extends Result<infer V, CliError> ? V : never,
    CliError
  > => {
    const source = snapshot.sources.find((candidate) => candidate.addonId === addonId);
    if (source === undefined) {
      return err(
        cliError.notFound("ADDON_NOT_FOUND", `Addon ${addonId} não encontrado.`, {
          details: { addon: addonId },
        }),
      );
    }
    const section = snapshot.addonSections[addonId] ?? {};
    const secrets = snapshot.secrets[addonId] ?? {};
    return ok({
      addonId,
      entries: source.manifest.configFields.map((field): AddonSettingEntry => {
        const secret = field.secret === true;
        return secret
          ? {
              key: field.key,
              secret,
              value: secrets[field.key] === undefined ? undefined : MASKED_SECRET,
            }
          : { key: field.key, secret, value: asSetting(section[field.key]) };
      }),
    });
  },
  setCliSetting: () => errAsync(engineErrors.notImplemented()),
  setAddonSetting: () => errAsync(engineErrors.notImplemented()),
});
