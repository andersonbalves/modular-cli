import { join } from "node:path";
import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  existingSelfVersion,
  prepareSelfVersion,
  recordPreviousVersion,
} from "./self-install-fs.js";

const fs = vi.hoisted(() => ({
  access: vi.fn(),
  cp: vi.fn(),
  mkdir: vi.fn(),
  readFile: vi.fn(),
  rename: vi.fn(),
  rm: vi.fn(),
  writeFile: vi.fn(),
}));
const atomic = vi.hoisted(() => ({ writeFileAtomic: vi.fn() }));
vi.mock("node:fs/promises", () => fs);
vi.mock("../filesystem/atomic-write.js", () => atomic);

const stage = { tempDir: "/t", finalDir: "/f" };
const entry = join("/f", "node_modules", "@modular-cli", "cli", "dist", "bin.js");
const missing = () => Object.assign(new Error("x"), { code: "ENOENT" });
const metadata = (cli: unknown, runtime: unknown) => {
  fs.readFile.mockResolvedValueOnce(JSON.stringify({ modularCli: { nodeVersion: cli } }));
  fs.readFile.mockResolvedValueOnce(JSON.stringify({ nodeVersion: runtime }));
};
const prepare = () => prepareSelfVersion("/h", stage, "1.0.0", "linux", "x64", "latest");

beforeEach(() => {
  vi.resetAllMocks();
});

describe("REQ-UPD self version install", () => {
  test("copies the runtime once and writes the version files", async () => {
    metadata("26.0.0", "26.0.0");
    fs.access.mockResolvedValueOnce(undefined).mockRejectedValueOnce(missing());
    const prepared = await prepare();
    expect(fs.rename).toHaveBeenCalledWith(
      `${join("/h", "runtime", "26.0.0")}.tmp`,
      join("/h", "runtime", "26.0.0"),
    );
    expect(prepared).toMatchObject({ finalEntry: entry, nodeVersion: "26.0.0" });
    expect(fs.writeFile.mock.calls.map((c) => c[0])).toEqual([
      join("/t", "version.json"),
      join("/t", "version.cmd"),
    ]);
  });

  test.each([
    ["x", "x", "invalid runtime version"],
    ["26.0.0", "25.0.0", "runtime version mismatch"],
  ])("rejects cli %s with runtime %s", async (cli, runtime, message) => {
    metadata(cli, runtime);
    await expect(prepare()).rejects.toThrow(message);
    expect(fs.writeFile).not.toHaveBeenCalled();
  });

  test("reads an existing version only when its metadata is consistent", async () => {
    fs.access.mockRejectedValueOnce(missing());
    expect(await existingSelfVersion(stage, "26.0.0")).toBeUndefined();
    fs.readFile.mockResolvedValue(JSON.stringify({ nodeVersion: "26.0.0", entry }));
    expect((await existingSelfVersion(stage, "26.0.0"))?.entry).toBe(entry);
    await expect(existingSelfVersion(stage, "25.0.0")).rejects.toThrow("invalid");
    fs.access.mockRejectedValueOnce(new Error("denied"));
    await expect(existingSelfVersion(stage, "26.0.0")).rejects.toThrow("denied");
  });

  test("records the previous version and channel", async () => {
    await recordPreviousVersion(stage, { a: 1 }, "1.0.0", "dev");
    expect(atomic.writeFileAtomic).toHaveBeenCalledWith(
      join("/f", "version.json"),
      '{"a":1,"previous":"1.0.0","channel":"dev"}\n',
    );
  });
});
