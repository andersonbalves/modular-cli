import type { ManifestData } from "../discovery/cache-entry.js";
import type { SecretValue } from "../home/decode-secrets.js";

export type SettingsRecord = Readonly<Record<string, unknown>>;

/** Keys the manifest declares `secret: true`. */
export const secretKeysOf = (manifest: Pick<ManifestData, "configFields">): readonly string[] =>
  manifest.configFields.filter((field) => field.secret === true).map((field) => field.key);

/**
 * The addon's own section of `config.yaml` merged with its secrets (REQ-EXEC-02).
 * Secret keys come only from `state/secrets.json`: a secret written in the YAML is ignored.
 */
export const mergeAddonSettings = (
  section: SettingsRecord | undefined,
  secrets: Readonly<Record<string, SecretValue>> | undefined,
  secretKeys: readonly string[],
): SettingsRecord => {
  const plain = Object.fromEntries(
    Object.entries(section ?? {}).filter(([key]) => !secretKeys.includes(key)),
  );
  const secret = Object.fromEntries(
    Object.entries(secrets ?? {}).filter(([key]) => secretKeys.includes(key)),
  );
  return { ...plain, ...secret };
};

const MASK = "[segredo]";

/** Replaces every secret value found in `text` (longest first, ignoring very short values). */
export const redactSecrets = (text: string, secretValues: readonly string[]): string =>
  [...secretValues]
    .filter((value) => value.length >= 3)
    .sort((a, b) => b.length - a.length)
    .reduce((current, value) => current.split(value).join(MASK), text);

/** String form of every secret value of one addon, for redaction. */
export const secretValuesOf = (
  secrets: Readonly<Record<string, SecretValue>> | undefined,
  secretKeys: readonly string[],
): readonly string[] =>
  secretKeys.flatMap((key) => (secrets?.[key] === undefined ? [] : [String(secrets[key])]));
