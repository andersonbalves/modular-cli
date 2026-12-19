import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { promote } from "./outputs.ts";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "outputs-"));
});
afterEach(() => rm(root, { recursive: true, force: true }));

const dir = async (name: string, file: string, text: string) => {
  const path = join(root, name);
  await mkdir(path);
  await writeFile(join(path, file), text);
  return path;
};

describe("promote", () => {
  it("replaces the previous output with the staged one in one step", async () => {
    const output = await dir("media", "old.gif", "old");
    const staging = await dir("staging", "new.gif", "new");
    await promote(output, staging);
    expect(await readFile(join(output, "new.gif"), "utf8")).toBe("new");
    await expect(readFile(join(output, "old.gif"))).rejects.toThrow();
  });

  it("creates the output when none exists", async () => {
    const staging = await dir("staging", "new.gif", "new");
    await promote(join(root, "media"), staging);
    expect(await readFile(join(root, "media/new.gif"), "utf8")).toBe("new");
  });

  it("keeps the previous output and fails clearly when another run holds the lock", async () => {
    const output = await dir("media", "old.gif", "old");
    await mkdir(`${output}.lock`);
    const staging = await dir("staging", "new.gif", "new");
    await expect(promote(output, staging)).rejects.toThrow(/busy/);
    expect(await readFile(join(output, "old.gif"), "utf8")).toBe("old");
  });
});
