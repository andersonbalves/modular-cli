import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  listPointerEntries,
  readPointer,
  removeStagedPointerDir,
  switchPointer,
} from "./pointer-dir.js";

describe("pointer directories", () => {
  it.each(["1", "0.2.0"])("atomically writes and reads pointer %s", async (value) => {
    const base = await mkdtemp(join(tmpdir(), "pointer-dir-"));
    try {
      const current = join(base, "current");
      expect(await readPointer(current)).toBeUndefined();
      await switchPointer(current, value);
      expect(await readFile(current, "utf8")).toBe(`${value}\n`);
      expect(await readPointer(current)).toBe(value);
      const stage = join(base, `${value}.tmp`);
      await mkdir(stage);
      await writeFile(join(stage, "partial"), "data");
      expect(await listPointerEntries(base)).toContain(`${value}.tmp`);
      await removeStagedPointerDir(stage);
      expect(await listPointerEntries(base)).not.toContain(`${value}.tmp`);
    } finally {
      await rm(base, { recursive: true, force: true });
    }
  });
});
