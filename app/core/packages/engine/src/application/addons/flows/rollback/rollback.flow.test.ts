import { join } from "node:path";
import { cliError, err, ok } from "@modular-cli/sdk";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakeHome, fakePaths } from "../../../../../test/support/fake-home.js";
import type { AddonLifecycleDeps } from "../prepare/prepare.flow.js";
import { rollbackAddon } from "./rollback.flow.js";

const locks = vi.hoisted(() => ({ takeResourceLocks: vi.fn() }));
const generations = vi.hoisted(() => ({
  readCurrentGeneration: vi.fn(async () => 2),
  findRollbackTarget: vi.fn(),
}));
const journal = vi.hoisted(() => ({
  recoverPendingJournal: vi.fn(),
  executeJournaledCommit: vi.fn(),
}));
vi.mock("../../../../adapters/outbound/filesystem/lock-file.js", () => locks);
vi.mock("../../../../adapters/outbound/filesystem/generations-fs.js", () => generations);
vi.mock("../../journal-recovery.js", () => journal);

const release = vi.fn(async () => undefined);
const inspector = { inspect: vi.fn() };
const dir = join(fakePaths.generationsDir, "1");
const deps = {
  home: fakeHome({
    [join(dir, "package.json")]: JSON.stringify({ dependencies: { a: "1", b: "1" } }),
    [join(dir, "package-lock.json")]: JSON.stringify({
      packages: { "node_modules/a": { version: "1" }, "node_modules/b": { version: "1" } },
    }),
  }).home,
  cliVersion: "1.0.0",
  inspector,
  lockMetadata: () => ({}),
} as unknown as AddonLifecycleDeps;

beforeEach(() => {
  vi.clearAllMocks();
  locks.takeResourceLocks.mockResolvedValue(ok({ release }));
  journal.recoverPendingJournal.mockResolvedValue(ok(undefined));
  generations.findRollbackTarget.mockResolvedValue({ generation: 1, stateSnapshot: undefined });
});

describe("REQ-INST-11 rollback", () => {
  test("journals a switch back with a rebuilt cache", async () => {
    inspector.inspect
      .mockResolvedValueOnce(ok({ id: "a" }))
      .mockResolvedValueOnce(err(cliError.internal("BROKEN", "x")));
    expect((await rollbackAddon(deps))._unsafeUnwrap()).toEqual({ generation: 1 });
    expect(journal.executeJournaledCommit.mock.calls[0]?.[1]).toMatchObject({
      kind: "rollback",
      targetGeneration: 1,
      previousGeneration: 2,
      desiredCache: { entries: { a: { status: "valid" }, b: { status: "invalid" } } },
    });
    expect(release).toHaveBeenCalledOnce();
  });

  test("fails without a previous generation", async () => {
    generations.findRollbackTarget.mockResolvedValue(undefined);
    expect((await rollbackAddon(deps))._unsafeUnwrapErr().code).toBe("NO_ROLLBACK_AVAILABLE");
    expect(release).toHaveBeenCalledOnce();
    expect(journal.executeJournaledCommit).not.toHaveBeenCalled();
  });

  test("releases the lock on a failed recovery or a throw", async () => {
    journal.recoverPendingJournal.mockResolvedValueOnce(err(cliError.internal("E", "x")));
    expect((await rollbackAddon(deps))._unsafeUnwrapErr().code).toBe("E");
    journal.executeJournaledCommit.mockRejectedValueOnce(new Error("x"));
    inspector.inspect.mockResolvedValue(ok({}));
    expect((await rollbackAddon(deps))._unsafeUnwrapErr().code).toBe("UNEXPECTED_FAILURE");
    expect(release).toHaveBeenCalledTimes(2);
  });
});
