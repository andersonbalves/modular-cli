import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import type { SettingValue } from "@modular-cli/module-api";
import { parseDocument } from "yaml";
import { DEFAULT_CLI_SETTINGS, type CliSettings } from "../../domain/home/decode-config.js";
import {
  takeResourceLocks,
  type FilesystemSafetyCheck,
  type LockMetadata,
} from "../../adapters/outbound/lock-file.js";
import { writeYamlSetting } from "../../adapters/outbound/yaml-editor.js";
import type { CliHomePort } from "../../ports.js";

export type CliSettingKey = "cli.theme" | "cli.telemetry.enabled" | "cli.showFarewell";

export const VALID_CLI_SETTING_KEYS: readonly CliSettingKey[] = [
  "cli.theme",
  "cli.telemetry.enabled",
  "cli.showFarewell",
];

const POLICY_KEYS = new Set([
  "trustedRegistries",
  "allowAddonInstall",
  "allowCommunityAddons",
  "cli.trustedRegistries",
  "cli.allowAddonInstall",
  "cli.allowCommunityAddons",
]);

const SHORT_TO_CANONICAL: Readonly<Record<string, CliSettingKey>> = {
  theme: "cli.theme",
  "cli.theme": "cli.theme",
  telemetryEnabled: "cli.telemetry.enabled",
  "cli.telemetry.enabled": "cli.telemetry.enabled",
  showFarewell: "cli.showFarewell",
  "cli.showFarewell": "cli.showFarewell",
};

const KEY_TO_YAML_PATH: Readonly<Record<CliSettingKey, readonly string[]>> = {
  "cli.theme": ["cli", "theme"],
  "cli.telemetry.enabled": ["cli", "telemetry", "enabled"],
  "cli.showFarewell": ["cli", "showFarewell"],
};

export interface CliSettingRow {
  readonly key: CliSettingKey;
  readonly value: SettingValue;
  readonly source: "file" | "default";
}

export interface ConfigFlowDeps {
  readonly home: CliHomePort;
  readonly now: () => string;
  readonly lockMetadata: (command: string) => LockMetadata;
  readonly filesystemSafe?: FilesystemSafetyCheck;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Computes effective CLI settings with their source (`file` vs `default`) (REQ-CFG-01). */
export const showCliSettings = (
  settings: CliSettings,
  rawConfigText: string | undefined,
): readonly CliSettingRow[] => {
  let cliSection: Record<string, unknown> | undefined;
  if (rawConfigText !== undefined && rawConfigText.trim() !== "") {
    try {
      const doc = parseDocument(rawConfigText);
      if (doc.errors.length === 0) {
        const js = doc.toJS() as unknown;
        if (isRecord(js) && isRecord(js["cli"])) {
          cliSection = js["cli"];
        }
      }
    } catch {
      // Fall back to default attribution
    }
  }

  const telemetry =
    cliSection !== undefined && isRecord(cliSection["telemetry"])
      ? cliSection["telemetry"]
      : undefined;

  return [
    {
      key: "cli.theme",
      value: settings.theme,
      source:
        cliSection !== undefined &&
        typeof cliSection["theme"] === "string" &&
        cliSection["theme"].trim() !== ""
          ? "file"
          : "default",
    },
    {
      key: "cli.telemetry.enabled",
      value: settings.telemetryEnabled,
      source:
        telemetry !== undefined && typeof telemetry["enabled"] === "boolean" ? "file" : "default",
    },
    {
      key: "cli.showFarewell",
      value: settings.showFarewell,
      source:
        cliSection !== undefined && typeof cliSection["showFarewell"] === "boolean"
          ? "file"
          : "default",
    },
  ];
};

/** Returns a single effective CLI setting value or `NOT_FOUND/UNKNOWN_SETTING` (REQ-CFG-01). */
export const getCliSetting = (
  settings: CliSettings,
  key: string,
): Result<SettingValue, CliError> => {
  const canonical = SHORT_TO_CANONICAL[key];
  if (canonical === undefined) {
    return err(
      cliError.notFound("UNKNOWN_SETTING", `Configuração desconhecida: ${key}.`, {
        hint: `Chaves válidas: ${VALID_CLI_SETTING_KEYS.join(", ")}.`,
        details: { key },
      }),
    );
  }
  if (canonical === "cli.theme") return ok(settings.theme ?? DEFAULT_CLI_SETTINGS.theme);
  if (canonical === "cli.telemetry.enabled") return ok(settings.telemetryEnabled);
  return ok(settings.showFarewell);
};

export const parseCliSettingValue = (
  key: CliSettingKey,
  raw: SettingValue,
): Result<SettingValue, CliError> => {
  if (key === "cli.theme") {
    if (typeof raw !== "string" || raw.trim() === "") {
      return err(
        cliError.validation(
          "INVALID_SETTING_VALUE",
          `Valor inválido para ${key}: esperado texto não vazio.`,
          { details: { key } },
        ),
      );
    }
    return ok(raw.trim());
  }

  // Boolean settings: cli.telemetry.enabled, cli.showFarewell
  if (typeof raw === "boolean") return ok(raw);
  if (raw === "true") return ok(true);
  if (raw === "false") return ok(false);
  return err(
    cliError.validation(
      "INVALID_SETTING_VALUE",
      `Valor inválido para ${key}: esperado true ou false.`,
      { details: { key } },
    ),
  );
};

/**
 * Validates and applies a targeted comment-preserving edit to `config.yaml` under the `config` lock
 * (REQ-CFG-02, REQ-CFG-03). Rejects policy keys with `VALIDATION/UNKNOWN_SETTING`.
 */
export const setCliSettingFlow = async (
  deps: ConfigFlowDeps,
  key: string,
  value: SettingValue,
): Promise<Result<void, CliError>> => {
  if (POLICY_KEYS.has(key)) {
    return err(
      cliError.validation("UNKNOWN_SETTING", `Configuração desconhecida: ${key}.`, {
        hint: "Definida pela política da CLI.",
        details: { key },
      }),
    );
  }

  const canonical = SHORT_TO_CANONICAL[key];
  if (canonical === undefined) {
    return err(
      cliError.notFound("UNKNOWN_SETTING", `Configuração desconhecida: ${key}.`, {
        hint: `Chaves válidas: ${VALID_CLI_SETTING_KEYS.join(", ")}.`,
        details: { key },
      }),
    );
  }

  const parsed = parseCliSettingValue(canonical, value);
  if (parsed.isErr()) return err(parsed.error);

  const lockOptions =
    deps.filesystemSafe === undefined ? {} : { filesystemSafe: deps.filesystemSafe };
  const lockRes = await takeResourceLocks(
    deps.home.paths.locksDir,
    ["config"],
    deps.lockMetadata("config set"),
    lockOptions,
  );
  if (lockRes.isErr()) return err(lockRes.error);
  const lock = lockRes.value;

  try {
    return await writeYamlSetting(
      deps.home.paths.configFile,
      KEY_TO_YAML_PATH[canonical],
      parsed.value,
    );
  } finally {
    await lock.release().catch(() => undefined);
  }
};
