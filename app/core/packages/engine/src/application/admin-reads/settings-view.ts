import { cliError, err, ok, ResultAsync, type CliError, type Result } from "@modular-cli/sdk";
import {
  MASKED_SECRET,
  type AddonSettingEntry,
  type SettingsAdminPort,
} from "@modular-cli/module-api";
import type { CommandSource } from "../../domain/discovery/source.js";
import type { AddonSections, CliSettings } from "../../domain/home/decode-config.js";
import type { Secrets } from "../../domain/home/decode-secrets.js";
import type {
  FilesystemSafetyCheck,
  LockMetadata,
} from "../../adapters/outbound/filesystem/lock-file.js";
import type { CliHomePort } from "../../ports.js";
import { showCliSettings } from "../config/show-cli-settings.js";

export interface SettingsSnapshot {
  readonly configPath: string;
  readonly rawConfigText?: string;
  readonly settings: CliSettings;
  readonly addonSections: AddonSections;
  readonly secrets: Secrets;
  readonly sources: readonly CommandSource[];
  readonly home?: CliHomePort;
  readonly now?: () => string;
  readonly lockMetadata?: (command: string) => LockMetadata;
  readonly filesystemSafe?: FilesystemSafetyCheck;
}

const asSetting = (value: unknown): AddonSettingEntry["value"] =>
  typeof value === "string" || typeof value === "number" || typeof value === "boolean"
    ? value
    : undefined;

/** Settings administration: reads + atomic config/secret writes (REQ-MOD-04/05, REQ-CFG-01..05). */
export const createSettingsAdmin = (snapshot: SettingsSnapshot): SettingsAdminPort => {
  const configDeps = () =>
    snapshot.home === undefined
      ? undefined
      : {
          home: snapshot.home,
          now: snapshot.now ?? (() => "1970-01-01T00:00:00.000Z"),
          lockMetadata:
            snapshot.lockMetadata ??
            ((command: string) => ({
              pid: 0,
              hostname: "host",
              startedAt: (snapshot.now ?? (() => "1970-01-01T00:00:00.000Z"))(),
              command,
            })),
          ...(snapshot.filesystemSafe === undefined
            ? {}
            : { filesystemSafe: snapshot.filesystemSafe }),
        };

  return {
    configPath: snapshot.configPath,
    cli: () => ({ ...snapshot.settings }),
    cliWithSources: () => showCliSettings(snapshot.settings, snapshot.rawConfigText),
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
    setCliSetting: (key, value) => {
      const deps = configDeps();
      if (deps === undefined) {
        return new ResultAsync(
          Promise.resolve(
            err(
              cliError.internal(
                "WRITE_RUNTIME_UNAVAILABLE",
                "Runtime de escrita de configuração não configurado.",
              ),
            ),
          ),
        );
      }
      return new ResultAsync(
        import("../config/set-setting.flow.js").then((mod) =>
          mod.setCliSettingFlow(deps, key, value),
        ),
      );
    },
    setAddonSetting: (addonId, key, value) => {
      const deps = configDeps();
      if (deps === undefined) {
        return new ResultAsync(
          Promise.resolve(
            err(
              cliError.internal(
                "WRITE_RUNTIME_UNAVAILABLE",
                "Runtime de escrita de configuração não configurado.",
              ),
            ),
          ),
        );
      }
      return new ResultAsync(
        import("../config/set-addon-setting.flow.js").then((mod) =>
          mod.setAddonSettingFlow({ ...deps, sources: snapshot.sources }, addonId, key, value),
        ),
      );
    },
    resetCliSettings: (options) => {
      const deps = configDeps();
      if (deps === undefined) {
        return new ResultAsync(
          Promise.resolve(
            err(
              cliError.internal(
                "WRITE_RUNTIME_UNAVAILABLE",
                "Runtime de escrita de configuração não configurado.",
              ),
            ),
          ),
        );
      }
      return new ResultAsync(
        import("../config/reset.flow.js").then((mod) =>
          mod.resetConfigFlow(deps, { confirmed: options?.confirmed ?? false }),
        ),
      );
    },
  };
};
