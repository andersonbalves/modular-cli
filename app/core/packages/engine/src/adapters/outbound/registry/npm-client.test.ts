import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { createNpmClient, mapNpmFailure } from "./npm-client.js";

const directories: string[] = [];
const makeTempDir = async (): Promise<string> => {
  const dir = await mkdtemp(join(tmpdir(), "addon-npm-"));
  directories.push(dir);
  return dir;
};

afterEach(async () => {
  await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const makeFakeNpm = async (dir: string, scriptBody: string): Promise<string> => {
  const binPath = join(dir, "fake-npm");
  await writeFile(binPath, `#!/usr/bin/env node\n${scriptBody}\n`, "utf8");
  await chmod(binPath, 0o755);
  return binPath;
};

describe("REQ-INST-13/14 npm-client", () => {
  test("runs the bundled npm CLI through its injected Node with no system npm on PATH", async () => {
    const dir = await makeTempDir();
    const argsFile = join(dir, "args.json");
    const npmCli = join(dir, "npm-cli.cjs");
    await writeFile(
      npmCli,
      `require("node:fs").writeFileSync(${JSON.stringify(argsFile)}, JSON.stringify(process.argv.slice(2)))`,
    );
    const client = createNpmClient({
      npmBin: process.execPath,
      npmArgs: [npmCli],
      env: { PATH: "" },
    });
    const result = await client.install(dir, ["@example/addon@1.0.0"]);
    expect(result.isOk()).toBe(true);
    expect(JSON.parse(await readFile(argsFile, "utf8"))).toContain("@example/addon@1.0.0");
  });

  test("passes required flags, never passes --userconfig, and passes --registry only when given", async () => {
    const dir = await makeTempDir();
    const argsFile = join(dir, "args.json");
    const fakeNpm = await makeFakeNpm(
      dir,
      `const fs = require("node:fs"); fs.writeFileSync(${JSON.stringify(argsFile)}, JSON.stringify(process.argv.slice(2)));`,
    );
    const client = createNpmClient({ npmBin: fakeNpm });

    const r1 = await client.install("/tmp/gen-1", ["@acme/skills@1.0.0"]);
    expect(r1.isOk()).toBe(true);
    const args1 = JSON.parse(await readFile(argsFile, "utf8")) as string[];
    expect(args1).toEqual([
      "install",
      "@acme/skills@1.0.0",
      "--prefix",
      "/tmp/gen-1",
      "--ignore-scripts",
      "--legacy-peer-deps",
      "--save-exact",
      "--no-audit",
      "--no-fund",
    ]);
    expect(args1.some((a) => a.startsWith("--userconfig"))).toBe(false);
    expect(args1).not.toContain("--registry");

    const r2 = await client.install("/tmp/gen-2", ["@acme/skills@1.0.0"], {
      registry: "http://localhost:48873/",
    });
    expect(r2.isOk()).toBe(true);
    const args2 = JSON.parse(await readFile(argsFile, "utf8")) as string[];
    expect(args2).toContain("--registry");
    expect(args2[args2.indexOf("--registry") + 1]).toBe("http://localhost:48873/");
    expect(args2.some((a) => a.startsWith("--userconfig"))).toBe(false);

    const r3 = await client.rebuild("/tmp/gen-2", ["better-sqlite3"]);
    expect(r3.isOk()).toBe(true);
    const args3 = JSON.parse(await readFile(argsFile, "utf8")) as string[];
    expect(args3).toEqual([
      "rebuild",
      "better-sqlite3",
      "--prefix",
      "/tmp/gen-2",
      "--foreground-scripts",
    ]);
    expect(args3).not.toContain("--ignore-scripts");
  });

  test("maps network errors to REGISTRY_UNAVAILABLE and other npm errors to NPM_FAILED with tail hint", () => {
    for (const pattern of ["ENOTFOUND", "ECONNREFUSED", "ETIMEDOUT"]) {
      const err = mapNpmFailure("instalar", 1, `npm error code ${pattern}\nnpm error failed`, "");
      expect(err.code).toBe("REGISTRY_UNAVAILABLE");
      expect(err.category).toBe("NETWORK");
    }

    for (const pattern of ["E404", "E401"]) {
      const err = mapNpmFailure(
        "instalar",
        1,
        `line1\nnpm error code ${pattern}\nnpm error detail`,
        "",
      );
      expect(err.code).toBe("NPM_FAILED");
      expect(err.category).toBe("INTERNAL");
      expect(err.hint).toContain(pattern);
      expect(err.details?.["npmCode"]).toBe(pattern);
    }
  });

  test("view parses JSON output from npm", async () => {
    const dir = await makeTempDir();
    const fakeNpm = await makeFakeNpm(
      dir,
      `process.stdout.write(JSON.stringify([{ version: "1.0.0", peerDependencies: { "@modular-cli/sdk": "^0.1.0" } }]));`,
    );
    const client = createNpmClient({ npmBin: fakeNpm });
    const result = await client.view("@acme/skills", ">=0.0.0");
    expect(result._unsafeUnwrap()).toEqual([
      { version: "1.0.0", peerDependencies: { "@modular-cli/sdk": "^0.1.0" } },
    ]);
  });

  test("abort signal kills npm and its spawned child process group and returns OPERATION_CANCELLED", async () => {
    const dir = await makeTempDir();
    const childPidFile = join(dir, "grandchild.pid");
    const fakeNpm = await makeFakeNpm(
      dir,
      [
        `const fs = require("node:fs");`,
        `const { spawn } = require("node:child_process");`,
        `const grandchild = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });`,
        `fs.writeFileSync(${JSON.stringify(childPidFile)}, String(grandchild.pid));`,
        `setInterval(() => {}, 1000);`,
      ].join("\n"),
    );

    const client = createNpmClient({ npmBin: fakeNpm });
    const controller = new AbortController();
    const promise = client.install(dir, ["@acme/skills@1.0.0"], { signal: controller.signal });

    // Wait for grandchild pid file to appear
    let grandchildPid = 0;
    for (let i = 0; i < 40; i += 1) {
      try {
        grandchildPid = Number(await readFile(childPidFile, "utf8"));
        if (grandchildPid > 0) break;
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 25));
    }
    expect(grandchildPid).toBeGreaterThan(0);

    controller.abort();
    const result = await promise;
    expect(result._unsafeUnwrapErr().code).toBe("OPERATION_CANCELLED");
    expect(result._unsafeUnwrapErr().category).toBe("CANCELLED");

    // Wait briefly for OS cleanup of process group, then verify grandchild is dead
    let alive = true;
    for (let i = 0; i < 30; i += 1) {
      try {
        process.kill(grandchildPid, 0);
        await new Promise((r) => setTimeout(r, 25));
      } catch {
        alive = false;
        break;
      }
    }
    expect(alive).toBe(false);
  });
});

test.skipIf(process.platform !== "linux")(
  "REQ-UPD-02 npm subprocess retains the update lock if its parent is killed",
  async () => {
    const { spawn } = await import("node:child_process");
    const { pathToFileURL } = await import("node:url");
    const { takeLock } = await import("../filesystem/lock-file.js");
    const dir = await makeTempDir();
    const lockPath = join(dir, "self-update.lock");
    const ready = join(dir, "npm.pid");
    const npmScript = join(dir, "npm.cjs");
    const worker = join(dir, "worker.mjs");
    await writeFile(
      npmScript,
      `require('node:fs').writeFileSync(${JSON.stringify(ready)}, String(process.pid)); setTimeout(() => process.stdout.write('[]'), 5000);`,
    );
    const lockModule = pathToFileURL(
      join(import.meta.dirname, "../../../../dist/adapters/outbound/filesystem/lock-file.js"),
    ).href;
    const npmModule = pathToFileURL(
      join(import.meta.dirname, "../../../../dist/adapters/outbound/registry/npm-client.js"),
    ).href;
    await writeFile(
      worker,
      `import { takeLock } from ${JSON.stringify(lockModule)}; import { createNpmClient } from ${JSON.stringify(npmModule)}; const lock = (await takeLock(${JSON.stringify(lockPath)}, { pid: process.pid, hostname: 'test', startedAt: '2026-01-01', command: 'test' }))._unsafeUnwrap(); await createNpmClient({ npmBin: process.execPath, npmArgs: [${JSON.stringify(npmScript)}] }).view('@x/y', 'latest', { lockFd: lock.fd }); await lock.release();`,
    );
    const child = spawn(process.execPath, [worker], { stdio: "ignore" });
    const exited = new Promise<void>((resolve) => child.once("exit", () => resolve()));
    let npmPid: number | undefined;
    try {
      for (let i = 0; i < 300; i++) {
        try {
          npmPid = Number(await readFile(ready, "utf8"));
          break;
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
      }
      expect(npmPid).toBeDefined();
      child.kill("SIGKILL");
      await exited;
      const metadata = {
        pid: process.pid,
        hostname: "test",
        startedAt: "2026-01-01",
        command: "test",
      };
      expect((await takeLock(lockPath, metadata)).isErr()).toBe(true);
      process.kill(npmPid!, "SIGKILL");
      npmPid = undefined;
      let acquired = await takeLock(lockPath, metadata);
      for (let i = 0; i < 100 && acquired.isErr(); i++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
        acquired = await takeLock(lockPath, metadata);
      }
      expect(acquired.isOk()).toBe(true);
      if (acquired.isOk()) await acquired.value.release();
    } finally {
      if (npmPid !== undefined) {
        try {
          process.kill(npmPid, "SIGKILL");
        } catch {}
      }
      if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
    }
  },
);
