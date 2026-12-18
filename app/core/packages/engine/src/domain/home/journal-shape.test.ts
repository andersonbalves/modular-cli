import { describe, expect, test } from "vitest";
import { JOURNAL_SCHEMA_VERSION, isCommitJournalShape } from "./journal-shape.js";

const journal = {
  schemaVersion: JOURNAL_SCHEMA_VERSION,
  kind: "staged",
  targetGeneration: 2,
  desiredState: {},
  desiredCache: {},
  removeSecrets: [],
};

describe("REQ-INST-08 commit journal shape", () => {
  test("accepts staged and rollback journals", () => {
    expect(isCommitJournalShape(journal)).toBe(true);
    expect(isCommitJournalShape({ ...journal, kind: "rollback" })).toBe(true);
  });

  test.each([
    { schemaVersion: 2 },
    { kind: "other" },
    { targetGeneration: "2" },
    { desiredState: [] },
    { desiredCache: null },
    { removeSecrets: {} },
  ])("rejects %o", (change) => {
    expect(isCommitJournalShape({ ...journal, ...change })).toBe(false);
  });
});
