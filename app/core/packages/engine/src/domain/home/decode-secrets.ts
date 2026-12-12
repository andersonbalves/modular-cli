import { warning, type HostWarning } from "./warnings.js";

export type SecretValue = string | number | boolean;
/** Secret settings keyed by addon id, then by setting key. */
export type Secrets = Readonly<Record<string, Readonly<Record<string, SecretValue>>>>;

export interface DecodedSecrets {
  readonly secrets: Secrets;
  readonly warnings: readonly HostWarning[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isSecretValue = (value: unknown): value is SecretValue =>
  typeof value === "string" || typeof value === "number" || typeof value === "boolean";

/** Decodes `state/secrets.json` (`{ schemaVersion: 1, addons: { <id>: { <key>: value } } }`). */
export const decodeSecrets = (text: string | undefined, file: string): DecodedSecrets => {
  if (text === undefined) return { secrets: {}, warnings: [] };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return {
      secrets: {},
      warnings: [
        warning(
          "SECRETS_UNPARSEABLE",
          `Não foi possível ler ${file}: JSON inválido; ignorando os segredos.`,
        ),
      ],
    };
  }
  if (!isRecord(raw) || !isRecord(raw["addons"])) {
    return {
      secrets: {},
      warnings: [
        warning(
          "SECRETS_UNPARSEABLE",
          `${file} não tem o formato esperado; ignorando os segredos.`,
        ),
      ],
    };
  }
  const secrets: Record<string, Record<string, SecretValue>> = {};
  const warnings: HostWarning[] = [];
  for (const [addonId, section] of Object.entries(raw["addons"])) {
    if (!isRecord(section)) {
      warnings.push(
        warning(
          "SECRETS_INVALID_ENTRY",
          `Seção ${addonId} em ${file} deve ser um objeto; ignorada.`,
        ),
      );
      continue;
    }
    secrets[addonId] = Object.fromEntries(
      Object.entries(section).filter((pair): pair is [string, SecretValue] =>
        isSecretValue(pair[1]),
      ),
    );
  }
  return { secrets, warnings };
};

/** Warns when the secrets file is readable by other users (POSIX only). The file is still read. */
export const checkSecretsMode = (
  mode: number,
  file: string,
  platform: string,
): HostWarning | undefined =>
  platform !== "win32" && (mode & 0o077) !== 0
    ? warning(
        "SECRETS_MODE",
        `${file} pode ser lido por outros usuários (modo ${(mode & 0o777).toString(8)}); o esperado é 600.`,
      )
    : undefined;
