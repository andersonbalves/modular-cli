import { join } from "node:path";
import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  journalPathOf,
  readJournal,
  readSecretsText,
  removeJournal,
  writeJournal,
  type CommitJournal,
} from "./journal-store.js";

const fs = vi.hoisted(() => ({ readFile: vi.fn(), rm: vi.fn() }));
const atomic = vi.hoisted(() => ({ writeFileAtomic: vi.fn() }));
vi.mock("node:fs/promises", () => fs);
vi.mock("./atomic-write.js", () => atomic);

const journal: CommitJournal = {
  schemaVersion: 1,
  operation: "install",
  kind: "staged",
  targetGeneration: 1,
  desiredState: {},
  desiredCache: { schemaVersion: 1, cliVersion: "1", entries: {} },
  removeSecrets: [],
};
const path = join("/locks", "addons.journal");
const failure = (code: string) => Object.assign(new Error(code), { code });

beforeEach(() => {
  vi.clearAllMocks();
});

describe("REQ-INST-08 journal store", () => {
  test("writes with owner-only mode and removes", async () => {
    await writeJournal("/locks", journal);
    expect(journalPathOf("/locks")).toBe(path);
    expect(atomic.writeFileAtomic).toHaveBeenCalledWith(path, expect.any(String), { mode: 0o600 });
    await removeJournal("/locks");
    expect(fs.rm).toHaveBeenCalledWith(path, { force: true });
  });

  test("reads a journal, or nothing when absent", async () => {
    fs.readFile.mockResolvedValueOnce(JSON.stringify(journal));
    expect((await readJournal("/locks"))._unsafeUnwrap()).toEqual(journal);
    fs.readFile.mockRejectedValueOnce(failure("ENOENT"));
    expect((await readJournal("/locks"))._unsafeUnwrap()).toBeUndefined();
  });

  test.each([
    ["JOURNAL_UNREADABLE", () => fs.readFile.mockRejectedValueOnce(failure("EACCES"))],
    ["JOURNAL_CORRUPT", () => fs.readFile.mockResolvedValueOnce("{")],
    ["JOURNAL_CORRUPT", () => fs.readFile.mockResolvedValueOnce("{}")],
  ])("reports %s", async (code, arrange) => {
    arrange();
    expect((await readJournal("/locks"))._unsafeUnwrapErr().code).toBe(code);
  });

  test("an unreadable secrets file counts as absent", async () => {
    fs.readFile.mockResolvedValueOnce("s");
    expect(await readSecretsText("/s")).toBe("s");
    fs.readFile.mockRejectedValueOnce(failure("EACCES"));
    expect(await readSecretsText("/s")).toBeUndefined();
  });
});
