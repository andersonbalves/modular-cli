import { ResultAsync, decode, okAsync, type CliError } from "@modular-cli/sdk";
import type { StandardSchemaV1 } from "@standard-schema/spec";
import type { SettingsRecord } from "../../domain/execution/addon-settings.js";
import { engineErrors } from "../../domain/errors/engine-errors.js";

const isRecord = (value: unknown): value is SettingsRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Settings the addon will read: its merged section, decoded with its own schema when it declares one.
 * A decoding failure fails the command with `VALIDATION/INVALID_ADDON_SETTINGS` naming the keys (REQ-EXEC-02).
 */
export const loadAddonSettings = (
  addonId: string,
  merged: SettingsRecord,
  loadConfigSchema: (() => Promise<StandardSchemaV1>) | undefined,
): ResultAsync<SettingsRecord, CliError> => {
  if (loadConfigSchema === undefined) return okAsync(merged);
  return ResultAsync.fromPromise(loadConfigSchema(), (cause) =>
    engineErrors.addonLoadFailed(addonId, cause),
  )
    .andThen((schema) => decode(schema, merged))
    .map((decoded) => (isRecord(decoded) ? decoded : merged))
    .mapErr((error) =>
      error.code === "SCHEMA_VALIDATION_FAILED"
        ? engineErrors.invalidAddonSettings(
            addonId,
            error.message.split("; ").map((issue) => `${addonId}.${issue}`),
          )
        : error,
    );
};
