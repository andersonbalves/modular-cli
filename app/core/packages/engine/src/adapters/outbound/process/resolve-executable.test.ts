import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { resolveExecutable } from "./resolve-executable.js";

let directory: string | undefined;
afterEach(async () => {
  if (directory !== undefined) await rm(directory, { recursive: true, force: true });
  directory = undefined;
});

const tool = async (name: string, mode: number) => {
  directory = await mkdtemp(join(tmpdir(), "resolve-"));
  await writeFile(join(directory, name), "#!/bin/sh\n");
  await chmod(join(directory, name), mode);
  return directory;
};

describe("REQ-PORT-11 resolveExecutable", () => {
  test.skipIf(process.platform === "win32")("finds an executable file on PATH", async () => {
    const dir = await tool("meu-agente", 0o755);
    expect(await resolveExecutable("meu-agente", { env: { PATH: `/nada:${dir}` } })).toBe(
      join(dir, "meu-agente"),
    );
  });

  test.skipIf(process.platform === "win32")("skips a file that is not executable", async () => {
    const dir = await tool("sem-permissao", 0o644);
    expect(await resolveExecutable("sem-permissao", { env: { PATH: dir } })).toBeUndefined();
  });

  test("returns undefined when it is not on PATH", async () => {
    expect(await resolveExecutable("nao-existe-xyz", { env: { PATH: "/nada" } })).toBeUndefined();
    expect(await resolveExecutable("x", { env: {} })).toBeUndefined();
  });
});
