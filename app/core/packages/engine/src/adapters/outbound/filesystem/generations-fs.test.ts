import { access, mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { homePathsOf } from "../../../domain/home/cli-home-layout.js";
import {
  acquireGenerationReaderLease,
  collectOldGenerations,
  commitStagedGeneration,
  findRollbackTarget,
  generationLeasePath,
  readCurrentGeneration,
  stageGeneration,
  switchCurrentPointer,
} from "./generations-fs.js";
import { writeSecrets } from "./secrets-writer.js";
import { writeAddonState } from "./state-writer.js";

const directories: string[] = [];
const makeTempHome = async () => {
  const root = await mkdtemp(join(tmpdir(), "addon-gen-"));
  directories.push(root);
  const paths = homePathsOf(root);
  await mkdir(paths.addonsDir, { recursive: true });
  await mkdir(paths.locksDir, { recursive: true });
  await mkdir(paths.stateDir, { recursive: true });
  return paths;
};

afterEach(async () => {
  await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const metadata = {
  pid: process.pid,
  hostname: "host",
  startedAt: "2026-01-01T00:00:00.000Z",
  command: "test",
};

const exists = async (path: string): Promise<boolean> => {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
};

describe("REQ-INST-04/08/11 generations-fs, state-writer and secrets-writer", () => {
  test("stages generations, cleans abandoned tmp dirs, commits atomically and supports rollback", async () => {
    const paths = await makeTempHome();
    await mkdir(join(paths.generationsDir, "99.tmp"), { recursive: true });

    // Generation 1 from empty home
    const stage1 = await stageGeneration(paths);
    expect(stage1.generation).toBe(1);
    expect(stage1.previous).toBeUndefined();
    expect(await exists(join(paths.generationsDir, "99.tmp"))).toBe(false);
    expect(await exists(join(stage1.tempDir, "package.json"))).toBe(true);
    expect(await readCurrentGeneration(paths.currentPointer)).toBeUndefined();

    await writeFile(
      join(stage1.tempDir, "package.json"),
      JSON.stringify({ name: "modular-cli-addons", dependencies: { "@acme/a": "1.0.0" } }),
    );
    await writeFile(
      join(stage1.tempDir, "package-lock.json"),
      JSON.stringify({ lockfileVersion: 3 }),
    );
    await commitStagedGeneration(paths, stage1);
    expect(await readCurrentGeneration(paths.currentPointer)).toBe(1);
    expect(await exists(stage1.finalDir)).toBe(true);
    expect(await exists(stage1.tempDir)).toBe(false);

    // Generation 2 copies package.json + package-lock.json from generation 1 and snapshots state
    const stage2 = await stageGeneration(paths);
    expect(stage2.generation).toBe(2);
    expect(stage2.previous).toBe(1);
    expect(await readFile(join(stage2.tempDir, "package.json"), "utf8")).toContain("@acme/a");
    expect(await exists(join(stage2.tempDir, "package-lock.json"))).toBe(true);

    const stateBefore = JSON.stringify({
      schemaVersion: 1,
      addons: { "@acme/a": { enabled: true } },
    });
    await commitStagedGeneration(paths, { ...stage2, previousStateJson: stateBefore });
    expect(await readCurrentGeneration(paths.currentPointer)).toBe(2);

    // Rollback finds generation 1 and its state snapshot
    const rollback = await findRollbackTarget(paths.generationsDir, 2);
    expect(rollback?.generation).toBe(1);
    expect(rollback?.stateSnapshot).toBe(stateBefore);

    await switchCurrentPointer(paths.currentPointer, rollback!.generation);
    expect(await readCurrentGeneration(paths.currentPointer)).toBe(1);
  });

  test("retains older generation while an independent reader process holds a shared lease, then collects after exit", async () => {
    const paths = await makeTempHome();

    // Commit generations 1, 2, 3
    for (let i = 1; i <= 3; i += 1) {
      const staged = await stageGeneration(paths);
      expect(staged.generation).toBe(i);
      await commitStagedGeneration(paths, staged);
    }

    // Spawn an independent reader holding a shared OS lease on generation 1
    const leaseFile = generationLeasePath(paths.locksDir, 1);
    const readerScript = [
      "const fs = require('node:fs');",
      "const lock = require('fs-native-extensions');",
      "const fd = fs.openSync(process.argv[1], 'a+');",
      "if (!lock.tryLock(fd, { shared: true })) process.exit(2);",
      "console.log('leased');",
      "setInterval(() => {}, 1000);",
    ].join("");
    const reader = spawn(process.execPath, ["-e", readerScript, leaseFile], {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "inherit"],
    });

    try {
      await once(reader.stdout, "data");

      // Active=3, previous=2 -> candidate is 1, but reader holds shared lease so 1 MUST be retained
      const removedWhileLeased = await collectOldGenerations(paths, 3, 2, metadata);
      expect(removedWhileLeased).toEqual([]);
      expect(await exists(join(paths.generationsDir, "1"))).toBe(true);

      // Reader exits -> OS releases shared lease -> next collection removes generation 1
      reader.kill("SIGKILL");
      await once(reader, "exit");

      const removedAfterExit = await collectOldGenerations(paths, 3, 2, metadata);
      expect(removedAfterExit).toEqual([1]);
      expect(await exists(join(paths.generationsDir, "1"))).toBe(false);
      expect(await exists(join(paths.generationsDir, "2"))).toBe(true);
      expect(await exists(join(paths.generationsDir, "3"))).toBe(true);
    } finally {
      if (reader.exitCode === null && reader.signalCode === null) reader.kill("SIGKILL");
    }
  });

  test("acquireGenerationReaderLease acquires a shared lease matching the current pointer", async () => {
    const paths = await makeTempHome();
    const staged = await stageGeneration(paths);
    await commitStagedGeneration(paths, staged);

    const lease1 = (await acquireGenerationReaderLease(paths, metadata))._unsafeUnwrap();
    const lease2 = (await acquireGenerationReaderLease(paths, metadata))._unsafeUnwrap();
    expect(lease1.generation).toBe(1);
    expect(lease2.generation).toBe(1);
    await lease1.release();
    await lease2.release();
  });

  test("writes state atomically and writes secrets with mode 0600", async () => {
    const paths = await makeTempHome();
    await writeAddonState(paths.addonsStateFile, {
      "@acme/skills": {
        enabled: true,
        origin: "registry",
        selector: "^1.0.0",
        installedAt: "2026-01-01T00:00:00.000Z",
        grants: { env: [], spawn: [] },
      },
    });
    expect(await readFile(paths.addonsStateFile, "utf8")).toContain("@acme/skills");

    await writeSecrets(paths.secretsFile, { devin: { token: "super-secret" } });
    const content = await readFile(paths.secretsFile, "utf8");
    expect(content).toContain("super-secret");
    if (process.platform !== "win32") {
      const mode = (await stat(paths.secretsFile)).mode & 0o777;
      expect(mode).toBe(0o600);
    }
  });
});
