export const JOURNAL_SCHEMA_VERSION = 1;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** What recovery accepts as a commit journal; anything else is corrupt. */
export const isCommitJournalShape = (value: unknown): boolean =>
  isRecord(value) &&
  value["schemaVersion"] === JOURNAL_SCHEMA_VERSION &&
  (value["kind"] === "staged" || value["kind"] === "rollback") &&
  typeof value["targetGeneration"] === "number" &&
  isRecord(value["desiredState"]) &&
  isRecord(value["desiredCache"]) &&
  Array.isArray(value["removeSecrets"]);
