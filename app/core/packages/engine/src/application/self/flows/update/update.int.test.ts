import { execFile, spawn } from "node:child_process";
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createNpmClient } from "../../../../adapters/outbound/registry/npm-client.js";
import { takeLock, type HeldLock } from "../../../../adapters/outbound/filesystem/lock-file.js";
import { updateCli, type SelfUpdateDeps } from "./self-update.flow.js";

// Real registry: publishes uniquely named prerelease fixtures of @modular-cli/cli under the
// `fixture` tag (never `latest`) and removes them afterwards. Needs Verdaccio (`task registry:up`).
const REGISTRY = "http://localhost:48873/";
const NODE = "26.15.0";
const exec = promisify(execFile);
const UPDATE_FLOW_URL = new URL(
  "../../../../../dist/application/self/flows/update/self-update.flow.js",
  import.meta.url,
).href;
const NPM_CLIENT_URL = new URL(
  "../../../../../dist/adapters/outbound/registry/npm-client.js",
  import.meta.url,
).href;

const stamp = Date.now().toString(36);
const v0 = "0.0.0-selfupdate.0";
const v1 = `0.0.0-selfupdate.${stamp}.1`;
const v2 = `0.0.0-selfupdate.${stamp}.2`;
const broken = `0.0.0-selfupdate.${stamp}.3`;
const published: string[] = [];

// The core `.npmrc` carries the registry credentials used by `publish` (as in the acceptance harness).
const NPMRC = fileURLToPath(new URL("../../../../../../../.npmrc", import.meta.url));
const env = { ...process.env, npm_config_registry: REGISTRY, npm_config_userconfig: NPMRC };

async function publishFixture(root: string, version: string, failsVerification: boolean) {
  const dir = join(root, version);
  await mkdir(join(dir, "dist"), { recursive: true });
  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({
      name: "@modular-cli/cli",
      version,
      bin: { "modular-cli": "dist/bin.js" },
      files: ["dist"],
      modularCli: { nodeVersion: NODE },
      optionalDependencies: { "@modular-cli/runtime-linux-x64": "0.1.0" },
    }),
  );
  await writeFile(
    join(dir, "dist", "bin.js"),
    `if (process.argv.includes("--version")) { process.stdout.write(${JSON.stringify(version)} + "\\n"); process.exit(${failsVerification ? 1 : 0}); }\n`,
  );
  await exec(
    "npm",
    [
      "--userconfig",
      NPMRC,
      "publish",
      "--tag",
      "fixture",
      "--ignore-scripts",
      "--registry",
      REGISTRY,
    ],
    { cwd: dir, env },
  );
  published.push(version);
}

const verify = async (node: string, entry: string, version: string): Promise<boolean> => {
  try {
    const { stdout } = await exec(node, [entry, "--version"], { timeout: 60000 });
    return stdout.trim() === version;
  } catch {
    return false;
  }
};

const depsFor = (home: string): SelfUpdateDeps => ({
  home,
  platform: "linux",
  arch: "x64",
  npm: createNpmClient({ env }),
  lockMetadata: {
    pid: process.pid,
    hostname: "test",
    startedAt: "2026-01-01",
    command: "self update",
  },
  filesystemSafe: async () => true,
  verify,
});

const currentOf = async (home: string) =>
  (await readFile(join(home, "versions", "current"), "utf8")).trim();

describe.skipIf(process.env["MODULAR_CLI_REGISTRY_TEST"] !== "1")(
  "self update against the local registry",
  () => {
    let home = "";
    let fixtures = "";
    let runningLease: HeldLock | undefined;
    const leaseMetadata = {
      pid: process.pid,
      hostname: "test",
      startedAt: "2026-01-01",
      command: "modular-cli run",
    };

    beforeAll(async () => {
      fixtures = await mkdtemp(join(tmpdir(), "self-update-fixtures-"));
      home = await mkdtemp(join(tmpdir(), "self-update-home-"));
      await publishFixture(fixtures, v1, false);
      await publishFixture(fixtures, v2, false);
      await publishFixture(fixtures, broken, true);
      // The installed CLI the first update starts from (pre-published, not fetched).
      await mkdir(join(home, "versions", v0), { recursive: true });
      await writeFile(
        join(home, "versions", v0, "version.json"),
        JSON.stringify({ nodeVersion: NODE, entry: "/old", channel: "latest" }),
      );
      await writeFile(join(home, "versions", "current"), `${v0}\n`);
    }, 300000);

    afterAll(async () => {
      for (const version of published)
        await exec(
          "npm",
          [
            "--userconfig",
            NPMRC,
            "unpublish",
            `@modular-cli/cli@${version}`,
            "--force",
            "--registry",
            REGISTRY,
          ],
          { env },
        ).catch(() => undefined);
      await rm(fixtures, { recursive: true, force: true });
      await rm(home, { recursive: true, force: true });
    });

    test("REQ-UPD-02 an update killed during its download keeps the active version, blocks until npm finishes, then recovers", async () => {
      const killedHome = await mkdtemp(join(tmpdir(), "self-update-killed-"));
      try {
        await mkdir(join(killedHome, "versions", v0), { recursive: true });
        await writeFile(
          join(killedHome, "versions", v0, "version.json"),
          JSON.stringify({ nodeVersion: NODE, entry: "/old", channel: "latest" }),
        );
        await writeFile(join(killedHome, "versions", "current"), `${v0}\n`);
        const staging = join(killedHome, "versions", `${v1}.tmp`);
        // The real update flow runs in a child process so it can be killed mid-install.
        const child = spawn(
          process.execPath,
          [
            "--input-type=module",
            "-e",
            `const { updateCli } = await import(${JSON.stringify(UPDATE_FLOW_URL)});
             const { createNpmClient } = await import(${JSON.stringify(NPM_CLIENT_URL)});
             await updateCli({ home: ${JSON.stringify(killedHome)}, platform: "linux", arch: "x64",
               npm: createNpmClient(), lockMetadata: { pid: process.pid, hostname: ${JSON.stringify(hostname())}, startedAt: "2026-01-01", command: "self update" },
               filesystemSafe: async () => true, verify: async () => true }, { version: ${JSON.stringify(v1)} });`,
          ],
          { env, detached: true, stdio: "ignore" },
        );
        const exited = new Promise<void>((resolve) => child.on("exit", () => resolve()));
        const deadline = Date.now() + 120000;
        while (
          !(await access(staging).then(
            () => true,
            () => false,
          ))
        ) {
          if (Date.now() > deadline || child.exitCode !== null)
            throw new Error("the update never reached the download stage");
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
        process.kill(-child.pid!, "SIGKILL");
        await exited;
        expect(await currentOf(killedHome)).toBe(v0);
        await expect(access(staging)).resolves.toBeUndefined();
        // The npm subprocess inherited the lock and keeps it while it finishes (design: lockFd).
        const blocked = await updateCli(depsFor(killedHome), { version: v1 });
        expect(blocked._unsafeUnwrapErr().code).toBe("OPERATION_IN_PROGRESS");
        expect(await currentOf(killedHome)).toBe(v0);

        let next = blocked;
        const retryUntil = Date.now() + 200000;
        while (
          next.isErr() &&
          next.error.code === "OPERATION_IN_PROGRESS" &&
          Date.now() < retryUntil
        ) {
          await new Promise((resolve) => setTimeout(resolve, 500));
          next = await updateCli(depsFor(killedHome), { version: v1 });
        }
        expect(next._unsafeUnwrap()).toEqual({ version: v1, upToDate: false });
        expect(await currentOf(killedHome)).toBe(v1);
        await expect(access(staging)).rejects.toThrow();
      } finally {
        await rm(killedHome, { recursive: true, force: true });
      }
    }, 300000);

    test("REQ-UPD-01 updates to a published version and keeps the previous one", async () => {
      const result = await updateCli(depsFor(home), { version: v1 });
      expect(result._unsafeUnwrap()).toEqual({ version: v1, upToDate: false });
      expect(await currentOf(home)).toBe(v1);
      expect(
        JSON.parse(await readFile(join(home, "versions", v1, "version.json"), "utf8")).previous,
      ).toBe(v0);
      await expect(readFile(join(home, "versions", v0, "version.json"))).resolves.toBeDefined();
      // A command started on v0 is running while later updates happen.
      runningLease = (
        await takeLock(join(home, "locks", `version-${v0}.lease`), leaseMetadata, {
          filesystemSafe: async () => true,
        })
      )._unsafeUnwrap();
    }, 300000);

    test("REQ-UPD-01 reports an already active version without changing anything", async () => {
      const result = await updateCli(depsFor(home), { version: v1 });
      expect(result._unsafeUnwrap()).toEqual({ version: v1, upToDate: true });
      expect(await currentOf(home)).toBe(v1);
    }, 300000);

    test("REQ-UPD-01 a version that fails verification leaves the active one in place", async () => {
      const result = await updateCli(depsFor(home), { version: broken });
      expect(result._unsafeUnwrapErr().code).toBe("UPDATE_VERIFICATION_FAILED");
      expect(await currentOf(home)).toBe(v1);
      await expect(
        readFile(join(home, "versions", `${broken}.tmp`, "version.json")),
      ).rejects.toThrow();
    }, 300000);

    test("REQ-UPD-06 an unknown version fails without changing the pointer", async () => {
      const result = await updateCli(depsFor(home), { version: "9.9.9" });
      expect(result._unsafeUnwrapErr().code).toBe("VERSION_NOT_FOUND");
      expect(await currentOf(home)).toBe(v1);
    }, 300000);

    test("REQ-UPD-02 a concurrent update fails while the first one holds the lock", async () => {
      const [first, second] = await Promise.all([
        updateCli(depsFor(home), { version: v2 }),
        updateCli(depsFor(home), { version: v2 }),
      ]);
      const outcomes = [first, second].map((result) => (result.isOk() ? "ok" : result.error.code));
      expect(outcomes.sort()).toEqual(["OPERATION_IN_PROGRESS", "ok"]);
      expect(await currentOf(home)).toBe(v2);
    }, 300000);

    test("REQ-UPD-02 the update to a newer version keeps the previous one as previous", async () => {
      expect(await currentOf(home)).toBe(v2);
      expect(
        JSON.parse(await readFile(join(home, "versions", v2, "version.json"), "utf8")).previous,
      ).toBe(v1);
    }, 300000);

    test("REQ-UPD-04 a version leased by a running command survives later updates until it exits", async () => {
      expect(await currentOf(home)).toBe(v2);
      await expect(readFile(join(home, "versions", v0, "version.json"))).resolves.toBeDefined();
      await runningLease?.release();
      runningLease = undefined;
      expect((await updateCli(depsFor(home), { version: v1 })).isOk()).toBe(true);
      expect(await currentOf(home)).toBe(v1);
      await expect(readFile(join(home, "versions", v0, "version.json"))).rejects.toThrow();
    }, 300000);
  },
);
