import { ok } from "@modular-cli/sdk";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakeHome, fakePaths } from "../../../test/support/fake-home.js";
import { resetConfigFlow } from "./reset.flow.js";

const locks = vi.hoisted(() => ({ takeResourceLocks: vi.fn() }));
const yaml = vi.hoisted(() => ({ backupConfigFile: vi.fn() }));
vi.mock("../../adapters/outbound/filesystem/lock-file.js", () => locks);
vi.mock("../../adapters/outbound/filesystem/yaml-editor.js", () => yaml);

const release = vi.fn(async () => undefined);
const deps = { home: fakeHome().home, now: () => "t", lockMetadata: () => ({}) as never };

beforeEach(() => {
  vi.clearAllMocks();
  locks.takeResourceLocks.mockResolvedValue(ok({ release }));
});

describe("REQ-CFG-05 configuration reset", () => {
  test("needs confirmation and then touches nothing", async () => {
    const result = await resetConfigFlow(deps, { confirmed: false });
    expect(result._unsafeUnwrapErr().code).toBe("CONFIRMATION_REQUIRED");
    expect(locks.takeResourceLocks).not.toHaveBeenCalled();
  });

  test("backs the file up under the config lock", async () => {
    yaml.backupConfigFile.mockResolvedValue("/b");
    const result = await resetConfigFlow(deps, { confirmed: true });
    expect(result._unsafeUnwrap()).toEqual({ backupPath: "/b" });
    expect(yaml.backupConfigFile).toHaveBeenCalledWith(fakePaths.configFile, "t");
    expect(release).toHaveBeenCalledOnce();
  });

  test("reports no backup when there was no file, and releases after a failure", async () => {
    yaml.backupConfigFile.mockResolvedValue(undefined);
    expect((await resetConfigFlow(deps, { confirmed: true }))._unsafeUnwrap()).toEqual({});
    yaml.backupConfigFile.mockRejectedValue(new Error("x"));
    await expect(resetConfigFlow(deps, { confirmed: true })).rejects.toThrow("x");
    expect(release).toHaveBeenCalledTimes(2);
  });
});
