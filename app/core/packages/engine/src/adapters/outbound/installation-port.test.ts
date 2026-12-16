import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { createInstallationPort } from "./installation-port.js";

test("REQ-UPD-03 reports installation status and rolls back to the previous version", async () => {
  const home = await mkdtemp(join(tmpdir(), "self-status-"));
  try {
    for (const [version, previous] of [
      ["0.1.0", null],
      ["0.2.0", "0.1.0"],
    ] as const) {
      const dir = join(home, "versions", version);
      await mkdir(dir, { recursive: true });
      await writeFile(
        join(dir, "version.json"),
        JSON.stringify({
          nodeVersion: "26.15.0",
          entry: join(dir, "bin.js"),
          channel: "dev",
          previous,
        }),
      );
      await writeFile(join(dir, "bin.js"), "fixture");
    }
    await writeFile(join(home, "versions", "current"), "0.2.0\n");
    const port = createInstallationPort({
      home,
      getNpm: async () => {
        throw new Error("unused");
      },
      lockMetadata: (command) => ({
        pid: process.pid,
        hostname: "test",
        startedAt: "2026-01-01",
        command,
      }),
      filesystemSafe: async () => true,
      envPath: `/usr/bin:${join(home, "bin")}`,
    });
    const status = (await port.status())._unsafeUnwrap();
    expect(status).toEqual({
      activeVersion: "0.2.0",
      nodeVersion: "26.15.0",
      installedVersions: ["0.1.0", "0.2.0"],
      channel: "dev",
      binOnPath: true,
    });
    expect((await port.rollback())._unsafeUnwrap().version).toBe("0.1.0");
    expect((await readFile(join(home, "versions", "current"), "utf8")).trim()).toBe("0.1.0");
    expect((await port.rollback())._unsafeUnwrapErr().code).toBe("NO_ROLLBACK_AVAILABLE");
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});
