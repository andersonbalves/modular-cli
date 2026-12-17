import { join } from "node:path";
import { cliError, err, ok } from "@modular-cli/sdk";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakeHome, fakePaths } from "../../../../../test/support/fake-home.js";
import type { AddonLifecycleDeps } from "../prepare/prepare.flow.js";
import { uninstallAddon } from "./uninstall.flow.js";

const locks = vi.hoisted(() => ({ takeResourceLocks: vi.fn() }));
const generations = vi.hoisted(() => ({
  readCurrentGeneration: vi.fn(async () => 1),
  stageGeneration: vi.fn(),
  removeStagedGeneration: vi.fn(async () => undefined),
  collectOldGenerations: vi.fn(async () => undefined),
}));
const journal = vi.hoisted(() => ({
  recoverPendingJournal: vi.fn(),
  executeJournaledCommit: vi.fn(),
}));
vi.mock("../../../../adapters/outbound/filesystem/lock-file.js", () => locks);
vi.mock("../../../../adapters/outbound/filesystem/generations-fs.js", () => generations);
vi.mock("../../journal-recovery.js", () => journal);

const release = vi.fn(async () => undefined);
const npm = { uninstall: vi.fn() };
const dir = join(fakePaths.generationsDir, "1");
const state = JSON.stringify({
  schemaVersion: 1,
  addons: { a: { enabled: true, origin: "tarball", installedAt: "t", grants: { env: [] } } },
});
const cache = JSON.stringify({
  schemaVersion: 1,
  cliVersion: "1",
  entries: {
    a: {
      key: { version: "1" },
      status: "valid",
      manifest: {
        id: "addon-a",
        apiVersion: 1,
        description: "d",
        commands: [],
        permissions: {},
        configFields: [],
      },
    },
  },
});
const deps = {
  home: fakeHome({
    [join(dir, "package.json")]: JSON.stringify({ dependencies: { a: "1" } }),
    [join(dir, "package-lock.json")]: JSON.stringify({
      packages: { "node_modules/a": { version: "1" } },
    }),
    [fakePaths.addonsStateFile]: state,
    [fakePaths.manifestCache]: cache,
  }).home,
  cliVersion: "1.0.0",
  npm,
  lockMetadata: () => ({}),
} as unknown as AddonLifecycleDeps;

beforeEach(() => {
  vi.clearAllMocks();
  locks.takeResourceLocks.mockResolvedValue(ok({ release }));
  journal.recoverPendingJournal.mockResolvedValue(ok(undefined));
  generations.stageGeneration.mockResolvedValue({ generation: 2, previous: 1, tempDir: "/t" });
  npm.uninstall.mockResolvedValue(ok(undefined));
});

describe("REQ-INST-10 uninstall", () => {
  test("journals removal of state, cache entry and secrets under both locks", async () => {
    expect((await uninstallAddon(deps, "a")).isOk()).toBe(true);
    expect(locks.takeResourceLocks.mock.calls[0]?.[1]).toEqual(["addons", "secrets"]);
    expect(journal.executeJournaledCommit.mock.calls[0]?.[1]).toMatchObject({
      operation: "uninstall",
      desiredState: {},
      desiredCache: { entries: {} },
      removeSecrets: ["addon-a"],
    });
    expect(release).toHaveBeenCalledOnce();
  });

  test("an unknown addon stages nothing", async () => {
    expect((await uninstallAddon(deps, "b"))._unsafeUnwrapErr().code).toBe("ADDON_NOT_INSTALLED");
    expect(generations.stageGeneration).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledOnce();
  });

  test("discards the staging when npm or the commit fails", async () => {
    npm.uninstall.mockResolvedValueOnce(err(cliError.internal("E", "x")));
    expect((await uninstallAddon(deps, "a"))._unsafeUnwrapErr().code).toBe("E");
    journal.executeJournaledCommit.mockRejectedValueOnce(new Error("x"));
    expect((await uninstallAddon(deps, "a"))._unsafeUnwrapErr().code).toBe("UNEXPECTED_FAILURE");
    expect(generations.removeStagedGeneration).toHaveBeenCalledTimes(2);
  });
});
