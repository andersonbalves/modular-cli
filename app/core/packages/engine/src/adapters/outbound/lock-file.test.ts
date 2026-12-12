import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import {
  isSafeLinuxFsMagic,
  isSafeLockFilesystem,
  isSafeWindowsLockPath,
  orderLockResources,
  takeLock,
  takeResourceLocks,
  type LockMetadata,
} from "./lock-file.js";

const directories: string[] = [];
const makeTempDir = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), "addon-lock-"));
  directories.push(dir);
  return dir;
};

afterEach(async () => {
  await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const metadata: LockMetadata = {
  pid: process.pid,
  hostname: "host",
  startedAt: "2026-01-01T00:00:00.000Z",
  command: "install",
};

describe("REQ-INST-12 resource locks and filesystem safety", () => {
  test("serializes holders and can be acquired again after release", async () => {
    const dir = await makeTempDir();
    const path = join(dir, "addons.lock");
    const first = (await takeLock(path, metadata))._unsafeUnwrap();
    const second = await takeLock(path, metadata);
    expect(second._unsafeUnwrapErr().code).toBe("OPERATION_IN_PROGRESS");
    expect(second._unsafeUnwrapErr().message).toContain(`PID ${process.pid}`);
    await first.release();
    // Releasing twice is idempotent
    await first.release();
    const next = (await takeLock(path, metadata))._unsafeUnwrap();
    await next.release();
  });

  test("fails closed if the filesystem has not been established as safe", async () => {
    const result = await takeLock("/mnt/remote/addons.lock", metadata, {
      filesystemSafe: async () => false,
    });
    const error = result._unsafeUnwrapErr();
    expect(error.code).toBe("LOCK_UNAVAILABLE");
    expect(error.message).toContain("/mnt/remote/addons.lock");
  });

  test("recognizes safe local filesystems and rejects network filesystems", async () => {
    expect(isSafeLinuxFsMagic(0xef53)).toBe(true); // ext4
    expect(isSafeLinuxFsMagic(0x01021994)).toBe(true); // tmpfs
    expect(isSafeLinuxFsMagic(0x6969)).toBe(false); // nfs
    expect(isSafeLinuxFsMagic(0xff534d42)).toBe(false); // cifs
    expect(isSafeLinuxFsMagic(0x01021997)).toBe(false); // 9p

    expect(isSafeWindowsLockPath("C:\\Users\\dev\\.modular-cli\\locks\\addons.lock")).toBe(true);
    expect(isSafeWindowsLockPath("\\\\server\\share\\locks\\addons.lock")).toBe(false);
    expect(isSafeWindowsLockPath("//server/share/locks/addons.lock")).toBe(false);
    expect(isSafeWindowsLockPath("\\\\?\\UNC\\server\\share\\addons.lock")).toBe(false);

    const dir = await makeTempDir();
    expect(await isSafeLockFilesystem(join(dir, "locks", "addons.lock"))).toBe(true);
  });

  test("OS releases a lock after the owner process crashes and stale metadata is replaced", async () => {
    const dir = await makeTempDir();
    const path = join(dir, "addons.lock");
    const script = [
      "const fs = require('node:fs');",
      "const lock = require('fs-native-extensions');",
      "const fd = fs.openSync(process.argv[1], 'a+');",
      "if (!lock.tryLock(fd)) process.exit(2);",
      "fs.writeFileSync(process.argv[1] + '.info', JSON.stringify({ pid: process.pid, hostname: 'child', startedAt: 'now', command: 'install' }));",
      "console.log('ready');",
      "setInterval(() => {}, 1000);",
    ].join("");
    const child = spawn(process.execPath, ["-e", script, path], {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "inherit"],
    });
    try {
      await once(child.stdout, "data");
      const inodeBefore = (await stat(path)).ino;
      const contended = await takeLock(path, metadata);
      expect(contended._unsafeUnwrapErr().code).toBe("OPERATION_IN_PROGRESS");
      expect(contended._unsafeUnwrapErr().message).toContain(`PID ${child.pid}`);

      child.kill("SIGKILL");
      await once(child, "exit");

      const acquired = (await takeLock(path, metadata))._unsafeUnwrap();
      try {
        const inodeAfter = (await stat(path)).ino;
        expect(inodeAfter).toBe(inodeBefore);
        const info = JSON.parse(await readFile(`${path}.info`, "utf8")) as LockMetadata;
        expect(info.pid).toBe(process.pid);
      } finally {
        await acquired.release();
      }
    } finally {
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    }
  });

  test("simultaneous stale metadata recovery grants the lock to at most one independent process without unlinking", async () => {
    const dir = await makeTempDir();
    const path = join(dir, "addons.lock");
    await writeFile(path, "");
    await writeFile(
      `${path}.info`,
      JSON.stringify({ pid: 999999, hostname: "dead", startedAt: "old", command: "install" }),
    );
    const initialInode = (await stat(path)).ino;

    const workerScript = [
      "const fs = require('node:fs');",
      "const lock = require('fs-native-extensions');",
      "const path = process.argv[1];",
      "const fd = fs.openSync(path, 'a+');",
      "if (!lock.tryLock(fd)) { process.stdout.write('contended'); process.exit(0); }",
      "fs.writeFileSync(path + '.info', JSON.stringify({ pid: process.pid, hostname: 'w', startedAt: 'now', command: 'recover' }));",
      "process.stdout.write('acquired');",
      "setTimeout(() => { lock.unlock(fd); fs.closeSync(fd); process.exit(0); }, 250);",
    ].join("");

    const children = Array.from({ length: 5 }, () =>
      spawn(process.execPath, ["-e", workerScript, path], {
        cwd: process.cwd(),
        stdio: ["ignore", "pipe", "inherit"],
      }),
    );

    const outcomes = await Promise.all(
      children.map(
        (child) =>
          new Promise<string>((resolveOutcome, rejectOutcome) => {
            let out = "";
            child.stdout.on("data", (chunk: Buffer) => {
              out += chunk.toString("utf8");
            });
            child.on("error", rejectOutcome);
            child.on("exit", () => resolveOutcome(out));
          }),
      ),
    );

    expect(outcomes.filter((o) => o === "acquired")).toHaveLength(1);
    expect(outcomes.filter((o) => o === "contended")).toHaveLength(4);
    expect((await stat(path)).ino).toBe(initialInode);
  });

  test("supports shared vs exclusive locks for generation leases", async () => {
    const dir = await makeTempDir();
    const path = join(dir, "gen-1.lease");
    const s1 = (await takeLock(path, metadata, { shared: true }))._unsafeUnwrap();
    const s2 = (await takeLock(path, metadata, { shared: true }))._unsafeUnwrap();
    const exclBlocked = await takeLock(path, metadata, { shared: false });
    expect(exclBlocked._unsafeUnwrapErr().code).toBe("OPERATION_IN_PROGRESS");

    await s1.release();
    expect((await takeLock(path, metadata))._unsafeUnwrapErr().code).toBe("OPERATION_IN_PROGRESS");

    await s2.release();
    const excl = (await takeLock(path, metadata))._unsafeUnwrap();
    expect((await takeLock(path, metadata, { shared: true }))._unsafeUnwrapErr().code).toBe(
      "OPERATION_IN_PROGRESS",
    );
    await excl.release();
  });

  test("acquires multiple resources in total order and rolls back on contention", async () => {
    expect(orderLockResources(["secrets", "addons", "config", "addons"])).toEqual([
      "addons",
      "config",
      "secrets",
    ]);

    const dir = await makeTempDir();
    const heldSecrets = (await takeLock(join(dir, "secrets.lock"), metadata))._unsafeUnwrap();
    const failed = await takeResourceLocks(dir, ["secrets", "addons"], metadata);
    expect(failed._unsafeUnwrapErr().code).toBe("OPERATION_IN_PROGRESS");

    // Because addons lock was rolled back when secrets failed, addons must be free now.
    const addonsNow = (await takeLock(join(dir, "addons.lock"), metadata))._unsafeUnwrap();
    await addonsNow.release();
    await heldSecrets.release();

    const both = (
      await takeResourceLocks(dir, ["secrets", "config", "addons"], metadata)
    )._unsafeUnwrap();
    expect((await takeLock(join(dir, "addons.lock"), metadata))._unsafeUnwrapErr().code).toBe(
      "OPERATION_IN_PROGRESS",
    );
    expect((await takeLock(join(dir, "config.lock"), metadata))._unsafeUnwrapErr().code).toBe(
      "OPERATION_IN_PROGRESS",
    );
    expect((await takeLock(join(dir, "secrets.lock"), metadata))._unsafeUnwrapErr().code).toBe(
      "OPERATION_IN_PROGRESS",
    );
    await both.release();
  });
});
