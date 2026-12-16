import { readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import type { ManifestCache } from "../../../domain/discovery/cache-entry.js";
import type { AddonStateEntry } from "../../../domain/home/decode-state.js";
import { writeFileAtomic } from "./atomic-write.js";

export const JOURNAL_SCHEMA_VERSION = 1;

export type JournalOperation = "install" | "update" | "uninstall" | "rollback";

/**
 * Commit journal persisted atomically at `locks/addons.journal` before switching `addons/current` (D3).
 * Never stores secret values — only addon IDs whose secrets must be removed on uninstall.
 */
export interface CommitJournal {
  readonly schemaVersion: typeof JOURNAL_SCHEMA_VERSION;
  readonly operation: JournalOperation;
  readonly kind: "staged" | "rollback";
  readonly targetGeneration: number;
  readonly previousGeneration?: number;
  readonly previousStateJson?: string;
  readonly desiredState: Readonly<Record<string, AddonStateEntry>>;
  readonly desiredCache: ManifestCache;
  readonly removeSecrets: readonly string[];
}

export const journalPathOf = (locksDir: string): string => join(locksDir, "addons.journal");

export const writeJournal = async (locksDir: string, journal: CommitJournal): Promise<void> => {
  await writeFileAtomic(journalPathOf(locksDir), `${JSON.stringify(journal, null, 2)}\n`, {
    mode: 0o600,
  });
};

export const removeJournal = async (locksDir: string): Promise<void> => {
  await rm(journalPathOf(locksDir), { force: true });
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const readJournal = async (
  locksDir: string,
): Promise<Result<CommitJournal | undefined, CliError>> => {
  const path = journalPathOf(locksDir);
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return ok(undefined);
    return err(
      cliError.internal("JOURNAL_UNREADABLE", `Não foi possível ler o journal em ${path}.`, {
        hint: "Verifique permissões em locks/addons.journal.",
        details: { path },
        cause: error,
      }),
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return err(
      cliError.internal("JOURNAL_CORRUPT", `Journal corrompido em ${path}.`, {
        hint: "Inspecione ou remova o arquivo após verificar o estado do addon home.",
        details: { path },
        cause: error,
      }),
    );
  }

  if (
    !isRecord(parsed) ||
    parsed["schemaVersion"] !== JOURNAL_SCHEMA_VERSION ||
    (parsed["kind"] !== "staged" && parsed["kind"] !== "rollback") ||
    typeof parsed["targetGeneration"] !== "number" ||
    !isRecord(parsed["desiredState"]) ||
    !isRecord(parsed["desiredCache"]) ||
    !Array.isArray(parsed["removeSecrets"])
  ) {
    return err(
      cliError.internal("JOURNAL_CORRUPT", `Journal com formato inválido em ${path}.`, {
        details: { path },
      }),
    );
  }

  return ok(parsed as unknown as CommitJournal);
};

export const readSecretsText = async (secretsPath: string): Promise<string | undefined> => {
  try {
    return await readFile(secretsPath, "utf8");
  } catch {
    return undefined;
  }
};
