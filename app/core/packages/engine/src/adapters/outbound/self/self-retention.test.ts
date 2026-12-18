import { join } from "node:path";
import { ok, err } from "@modular-cli/sdk";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { collectSelfVersions } from "./self-retention.js";

const fs = vi.hoisted(() => ({ readFile: vi.fn(), readdir: vi.fn(), rm: vi.fn() }));
const locks = vi.hoisted(() => ({ takeLock: vi.fn() }));
const versions = vi.hoisted(() => ({ readCurrentVersion: vi.fn() }));
vi.mock("node:fs/promises", () => fs);
vi.mock("../filesystem/lock-file.js", () => locks);
vi.mock("./versions-fs.js", () => versions);

const release = vi.fn();
const removed = () => fs.rm.mock.calls.map((call) => call[0]);
const run = () => collectSelfVersions("/h", "3.0.0", "2.0.0", {} as never);

beforeEach(() => {
  vi.resetAllMocks();
  locks.takeLock.mockResolvedValue(ok({ release }));
  versions.readCurrentVersion.mockResolvedValue("3.0.0");
  fs.readdir
    .mockResolvedValueOnce(["1.0.0", "2.0.0", "3.0.0", "current"])
    .mockResolvedValueOnce(["2.0.0", "3.0.0"])
    .mockResolvedValueOnce(["24.0.0", "26.0.0"]);
  fs.readFile.mockResolvedValue(JSON.stringify({ nodeVersion: "26.0.0" }));
});

describe("REQ-UPD self version retention", () => {
  test("removes old versions and unreferenced runtimes", async () => {
    await run();
    expect(removed()).toEqual([join("/h", "versions", "1.0.0"), join("/h", "runtime", "24.0.0")]);
    expect(release).toHaveBeenCalledOnce();
  });

  test("keeps leased versions", async () => {
    locks.takeLock.mockResolvedValue(err({}));
    await run();
    expect(removed()).toEqual([join("/h", "runtime", "24.0.0")]);
  });

  test("stops if the active version moved", async () => {
    versions.readCurrentVersion.mockResolvedValue("4.0.0");
    await run();
    expect(removed()).toEqual([]);
    expect(release).toHaveBeenCalledOnce();
  });

  test("keeps every runtime when a version file is unreadable", async () => {
    fs.readFile.mockRejectedValue(new Error("x"));
    await run();
    expect(removed()).toEqual([join("/h", "versions", "1.0.0")]);
  });
});
