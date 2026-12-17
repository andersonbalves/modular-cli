import { access, mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { commitVersion, readCurrentVersion, stageVersion } from "./versions-fs.js";

describe("REQ-UPD-01 version pointer directories", () => {
  it("cleans abandoned version stages and switches only after a staged version is committed", async () => {
    const root = await mkdtemp(join(tmpdir(), "versions-fs-"));
    try {
      const currentPointer = join(root, "current");
      await writeFile(currentPointer, "0.1.0\n");
      await mkdir(join(root, "0.1.0"));
      await mkdir(join(root, "0.9.0.tmp"));
      await mkdir(join(root, "other.tmp"));
      const staged = await stageVersion(root, "0.2.0");
      expect(await readCurrentVersion(currentPointer)).toBe("0.1.0");
      await expect(access(join(root, "0.9.0.tmp"))).rejects.toThrow();
      await access(join(root, "other.tmp"));
      await writeFile(join(staged.tempDir, "version.json"), "{}");
      await commitVersion(currentPointer, staged);
      expect(await readFile(currentPointer, "utf8")).toBe("0.2.0\n");
      await access(join(root, "0.2.0", "version.json"));
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
  it("rejects unsafe version names", async () => {
    const root = await mkdtemp(join(tmpdir(), "versions-fs-"));
    try {
      await expect(stageVersion(root, "../../escape")).rejects.toThrow();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

it("REQ-UPD-04 retains leased versions and their runtimes until later collection", async () => {
  const { takeLock } = await import("../filesystem/lock-file.js");
  const { collectSelfVersions } = await import("./self-retention.js");
  const root = await mkdtemp(join(tmpdir(), "version-retention-"));
  try {
    const versions = join(root, "versions");
    for (const [version, nodeVersion] of [
      ["0.1.0", "24.0.0"],
      ["0.2.0", "25.0.0"],
      ["0.3.0", "26.0.0"],
    ] as const) {
      await mkdir(join(versions, version), { recursive: true });
      await mkdir(join(root, "runtime", nodeVersion), { recursive: true });
      await writeFile(join(versions, version, "version.json"), JSON.stringify({ nodeVersion }));
    }
    await writeFile(join(versions, "current"), "0.3.0\n");
    const metadata = {
      pid: process.pid,
      hostname: "test",
      startedAt: "2026-01-01",
      command: "test",
    };
    const safe = async () => true;
    const shared = (
      await takeLock(join(root, "locks", "version-0.1.0.lease"), metadata, {
        shared: true,
        filesystemSafe: safe,
      })
    )._unsafeUnwrap();
    await collectSelfVersions(root, "0.3.0", "0.2.0", metadata, safe);
    await access(join(versions, "0.1.0"));
    await access(join(root, "runtime", "24.0.0"));
    await shared.release();
    await collectSelfVersions(root, "0.3.0", "0.2.0", metadata, safe);
    await expect(access(join(versions, "0.1.0"))).rejects.toThrow();
    await expect(access(join(root, "runtime", "24.0.0"))).rejects.toThrow();
    await access(join(root, "runtime", "25.0.0"));
    await access(join(root, "runtime", "26.0.0"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
