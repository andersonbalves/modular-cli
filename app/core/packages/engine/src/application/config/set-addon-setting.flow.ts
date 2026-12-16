import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import type { SettingValue } from "@modular-cli/module-api";
import type { CommandSource } from "../../domain/discovery/source.js";
import { decodeSecrets, type SecretValue } from "../../domain/home/decode-secrets.js";
import { readSecretsText } from "../../adapters/outbound/filesystem/journal-store.js";
import { takeResourceLocks } from "../../adapters/outbound/filesystem/lock-file.js";
import { writeSecrets } from "../../adapters/outbound/filesystem/secrets-writer.js";
import { writeYamlSetting } from "../../adapters/outbound/filesystem/yaml-editor.js";
import type { ConfigFlowDeps } from "./set-setting.flow.js";

const coerceFieldValue = (
  key: string,
  expectedType: "string" | "number" | "boolean",
  raw: SettingValue,
): Result<SecretValue, CliError> => {
  if (expectedType === "string") {
    return ok(String(raw));
  }
  if (expectedType === "boolean") {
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
  }
  // number
  if (typeof raw === "number" && Number.isFinite(raw)) return ok(raw);
  if (typeof raw === "string" && raw.trim() !== "") {
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) return ok(parsed);
  }
  return err(
    cliError.validation(
      "INVALID_SETTING_VALUE",
      `Valor inválido para ${key}: esperado um número.`,
      {
        details: { key },
      },
    ),
  );
};

/**
 * Validates and persists a per-addon setting: plain fields go to `<addonId>.<key>` in `config.yaml`
 * under the `config` lock; secret fields go to `state/secrets.json` (0600) under `config` -> `secrets`
 * locks and never touch `config.yaml` (REQ-CFG-04, D3, D10).
 */
export const setAddonSettingFlow = async (
  deps: ConfigFlowDeps & { readonly sources: readonly CommandSource[] },
  addonId: string,
  key: string,
  value: SettingValue,
): Promise<Result<{ readonly secret: boolean }, CliError>> => {
  const source = deps.sources.find((candidate) => candidate.addonId === addonId);
  if (source === undefined) {
    return err(
      cliError.notFound("ADDON_NOT_FOUND", `Addon ${addonId} não encontrado.`, {
        details: { addon: addonId },
      }),
    );
  }

  const field = source.manifest.configFields.find((f) => f.key === key);
  if (field === undefined) {
    const declared = source.manifest.configFields.map((f) => f.key).join(", ");
    return err(
      cliError.notFound("UNKNOWN_SETTING", `Configuração desconhecida: ${key}.`, {
        hint:
          declared.length > 0
            ? `Campos declarados: ${declared}.`
            : "Este addon não declara configurações.",
        details: { addon: addonId, key },
      }),
    );
  }

  const coerced = coerceFieldValue(key, field.type, value);
  if (coerced.isErr()) return err(coerced.error);

  const lockOptions =
    deps.filesystemSafe === undefined ? {} : { filesystemSafe: deps.filesystemSafe };

  if (field.secret === true) {
    // Acquire config -> secrets in total order (D3, D7, REQ-CFG-04)
    const lockRes = await takeResourceLocks(
      deps.home.paths.locksDir,
      ["config", "secrets"],
      deps.lockMetadata(`config addon ${addonId} set ${key}`),
      lockOptions,
    );
    if (lockRes.isErr()) return err(lockRes.error);
    const lock = lockRes.value;
    try {
      const existingText = await readSecretsText(deps.home.paths.secretsFile);
      const current = decodeSecrets(existingText, deps.home.paths.secretsFile).secrets;
      const nextSecrets = {
        ...current,
        [addonId]: {
          ...(current[addonId] ?? {}),
          [key]: coerced.value,
        },
      };
      await writeSecrets(deps.home.paths.secretsFile, nextSecrets);
      return ok({ secret: true });
    } finally {
      await lock.release().catch(() => undefined);
    }
  }

  const lockRes = await takeResourceLocks(
    deps.home.paths.locksDir,
    ["config"],
    deps.lockMetadata(`config addon ${addonId} set ${key}`),
    lockOptions,
  );
  if (lockRes.isErr()) return err(lockRes.error);
  const lock = lockRes.value;
  try {
    const written = await writeYamlSetting(
      deps.home.paths.configFile,
      [addonId, key],
      coerced.value,
    );
    return written.map(() => ({ secret: false }));
  } finally {
    await lock.release().catch(() => undefined);
  }
};
