import { describe, expect, test, vi } from "vitest";
import { homePathsOf } from "../domain/home/cli-home-layout.js";
import { createLifecycleStore } from "./lifecycle-store.js";

const fx = vi.hoisted(() => ({
  collectOldGenerations: vi.fn(),
  removeStagedGeneration: vi.fn(),
  stageGeneration: vi.fn(),
  takeResourceLocks: vi.fn(),
  executeJournaledCommit: vi.fn(),
  recoverPendingJournal: vi.fn(),
}));
vi.mock("../adapters/outbound/filesystem/generations-fs.js", () => fx);
vi.mock("../adapters/outbound/filesystem/lock-file.js", () => fx);
vi.mock("../application/addons/journal-recovery.js", () => fx);

describe("lifecycle store composition", () => {
  test("binds every transaction effect to one CLI home", async () => {
    const paths = homePathsOf("/h");
    const store = createLifecycleStore(paths);
    const metadata = {} as never;
    await store.lock(metadata, {});
    await store.recover();
    await store.stage();
    await store.discard("/t");
    await store.commit({} as never);
    await store.collect(2, 1, metadata, {});
    expect(fx.takeResourceLocks).toHaveBeenCalledWith(paths.locksDir, ["addons"], metadata, {});
    expect(fx.recoverPendingJournal).toHaveBeenCalledWith(paths);
    expect(fx.stageGeneration).toHaveBeenCalledWith(paths);
    expect(fx.removeStagedGeneration).toHaveBeenCalledWith("/t");
    expect(fx.executeJournaledCommit).toHaveBeenCalledWith(paths, {}, undefined);
    expect(fx.collectOldGenerations).toHaveBeenCalledWith(paths, 2, 1, metadata, {});
  });
});
