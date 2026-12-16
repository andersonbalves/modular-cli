import type { Secrets } from "../../../domain/home/decode-secrets.js";
import { writeFileAtomic } from "./atomic-write.js";

export const SECRETS_SCHEMA_VERSION = 1;

export const encodeSecrets = (secrets: Secrets): string =>
  `${JSON.stringify({ schemaVersion: SECRETS_SCHEMA_VERSION, addons: secrets }, null, 2)}\n`;

/** Atomically writes `state/secrets.json` with mode `0o600` set at creation (REQ-CFG-04, D10). */
export const writeSecrets = async (path: string, secrets: Secrets): Promise<void> => {
  await writeFileAtomic(path, encodeSecrets(secrets), { mode: 0o600 });
};
