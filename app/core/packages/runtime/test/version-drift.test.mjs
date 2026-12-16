import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifyRuntimeVersions } from "../build-runtimes.mjs";

test("REQ-RT-04 rejects a runtime built for a different Node version", async () => {
  const dir = await mkdtemp(join(tmpdir(), "runtime-versions-"));
  try {
    for (const target of ["linux-x64", "linux-arm64", "darwin-arm64", "darwin-x64", "win32-x64"]) {
      const targetDir = join(dir, `runtime-${target}`);
      await mkdir(targetDir);
      await writeFile(join(targetDir, "runtime.json"), JSON.stringify({ nodeVersion: "26.15.0" }));
    }
    const runtime = join(dir, "runtime-linux-x64");
    await writeFile(join(runtime, "runtime.json"), JSON.stringify({ nodeVersion: "26.14.0" }));
    await assert.rejects(() => verifyRuntimeVersions(dir, "26.15.0"), /26\.15\.0.*26\.14\.0/);
    await writeFile(join(runtime, "runtime.json"), JSON.stringify({ nodeVersion: "26.15.0" }));
    await verifyRuntimeVersions(dir, "26.15.0");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
