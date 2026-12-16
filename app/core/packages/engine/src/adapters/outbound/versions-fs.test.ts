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
