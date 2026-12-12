import { access, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ok } from "@modular-cli/sdk";
import { afterEach, describe, expect, test } from "vitest";
import { homePathsOf } from "../../domain/home/cli-home-layout.js";
import { testPolicy } from "../../domain/policy/policy-fixtures.js";
import { createFsCliHome } from "../../adapters/outbound/fs-cli-home.js";
import { readCurrentGeneration } from "../../adapters/outbound/generations-fs.js";
import type { ManifestInspector } from "../../adapters/outbound/manifest-inspector.js";
import type { NpmClient } from "../../adapters/outbound/npm-client.js";
import { writeScaffoldProject } from "../../adapters/outbound/scaffold-writer.js";
import { createPreparedHandleManager, type AddonWriteRuntime } from "./list-addons.js";

const directories: string[] = [];
const makeTempDir = async (prefix: string) => {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  directories.push(dir);
  return dir;
};

afterEach(async () => {
  await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const makeRuntime = async (): Promise<AddonWriteRuntime> => {
  const root = await makeTempDir("mod-writes-");
  const paths = homePathsOf(root);
  await mkdir(paths.addonsDir, { recursive: true });
  await mkdir(paths.locksDir, { recursive: true });
  await mkdir(paths.stateDir, { recursive: true });
  const home = createFsCliHome(paths, { now: () => 1_700_000_000_000 });

  const npm: NpmClient = {
    async view() {
      return ok([{ version: "1.0.0", peerDependencies: { "@modular-cli/sdk": "^0.1.0" } }]);
    },
    async install(generationDir, specs) {
      const name = specs[0]!.replace(/@[^@]+$/, "");
      const pkgDir = join(generationDir, "node_modules", ...name.split("/"));
      await mkdir(pkgDir, { recursive: true });
      await writeFile(join(pkgDir, "package.json"), JSON.stringify({ name, version: "1.0.0" }));
      await writeFile(
        join(generationDir, "package.json"),
        JSON.stringify({ name: "modular-cli-addons", dependencies: { [name]: "1.0.0" } }),
      );
      await writeFile(
        join(generationDir, "package-lock.json"),
        JSON.stringify({
          lockfileVersion: 3,
          packages: {
            [`node_modules/${name}`]: {
              version: "1.0.0",
              resolved: `https://registry.npmjs.org/${name}/-/1.0.0.tgz`,
            },
          },
        }),
      );
      return ok(undefined);
    },
    async uninstall() {
      return ok(undefined);
    },
    async rebuild() {
      return ok(undefined);
    },
  };

  const inspector: ManifestInspector = {
    async inspect({ packageName }) {
      return ok({
        id: packageName.replace(/^@[^/]+\//, ""),
        apiVersion: 1,
        description: "Test",
        commandPrefix: "t",
        commands: [{ path: ["t", "go"], summary: "Go", args: [], options: [] }],
        permissions: { env: ["TOKEN"] },
        configFields: [],
      });
    },
  };

  return {
    home,
    policy: testPolicy,
    cliVersion: "0.1.0",
    hostSdkVersion: "0.1.0",
    now: () => "2026-01-01T00:00:00.000Z",
    lockMetadata: (command) => ({
      pid: process.pid,
      hostname: "host",
      startedAt: "2026-01-01T00:00:00.000Z",
      command,
    }),
    getNpm: async () => npm,
    getInspector: async () => inspector,
  };
};

describe("REQ-MOD-05 two-phase prepared handles and scaffold writer", () => {
  test("enforces command ownership, single-use commit and idempotent abort", async () => {
    const runtime = await makeRuntime();
    const manager = createPreparedHandleManager();
    const cmdA = manager.createPort("cmd-A", [], runtime);
    const cmdB = manager.createPort("cmd-B", [], runtime);

    const prepared = (await cmdA.prepareInstall({ spec: "@community/demo" }))._unsafeUnwrap();
    expect(prepared.previews).toHaveLength(1);
    expect(prepared.previews[0]?.requiresConsent).toBe(true);

    // Different command owner cannot commit or abort cmd-A's handle
    expect((await cmdB.commit(prepared, { trust: true }))._unsafeUnwrapErr().code).toBe(
      "INVALID_PREPARED_OPERATION",
    );
    expect((await cmdB.abort(prepared))._unsafeUnwrapErr().code).toBe("INVALID_PREPARED_OPERATION");

    // Owner commits once -> succeeds
    const committed = (
      await cmdA.commit(prepared, { trust: true, grantEnv: ["TOKEN"] })
    )._unsafeUnwrap();
    expect(committed[0]?.packageName).toBe("@community/demo");

    // Second commit on same handle is rejected (single-use)
    expect((await cmdA.commit(prepared, { trust: true }))._unsafeUnwrapErr().code).toBe(
      "INVALID_PREPARED_OPERATION",
    );

    // Prepare another and abort twice -> idempotent, active generation unchanged
    const prep2 = (await cmdA.prepareInstall({ spec: "@community/demo2" }))._unsafeUnwrap();
    (await cmdA.abort(prep2))._unsafeUnwrap();
    (await cmdA.abort(prep2))._unsafeUnwrap();
    expect(await readCurrentGeneration(runtime.home.paths.currentPointer)).toBe(1);
  });

  test("cleanupOwner automatically aborts unclosed handles and releases the lock", async () => {
    const runtime = await makeRuntime();
    const manager = createPreparedHandleManager();
    const cmdA = manager.createPort("cmd-A", [], runtime);

    (await cmdA.prepareInstall({ spec: "@community/unclosed" }))._unsafeUnwrap();
    // Cleanup simulates command finalization without commit/abort
    await manager.cleanupOwner("cmd-A");

    // Lock is released and next command can prepare cleanly
    const cmdB = manager.createPort("cmd-B", [], runtime);
    const next = (await cmdB.prepareInstall({ spec: "@community/after" }))._unsafeUnwrap();
    await cmdB.abort(next);
  });

  test("scaffold.writeProject writes into empty directory and refuses non-empty target with TARGET_NOT_EMPTY", async () => {
    const emptyDir = await makeTempDir("scaffold-empty-");
    const okRes = await writeScaffoldProject(emptyDir, [
      { path: "package.json", content: '{"name":"demo"}' },
      { path: "src/index.ts", content: "export default {};" },
    ]);
    expect(okRes.isOk()).toBe(true);
    expect(await readFile(join(emptyDir, "src/index.ts"), "utf8")).toBe("export default {};");

    // Now directory is non-empty -> refused without touching existing files
    const conflict = await writeScaffoldProject(emptyDir, [
      { path: "extra.txt", content: "should not be written" },
    ]);
    expect(conflict._unsafeUnwrapErr().code).toBe("TARGET_NOT_EMPTY");
    await expect(access(join(emptyDir, "extra.txt"))).rejects.toThrow();

    // Path traversal rejected
    const badPath = await writeScaffoldProject(await makeTempDir("scaffold-bad-"), [
      { path: "../escape.txt", content: "nope" },
    ]);
    expect(badPath._unsafeUnwrapErr().code).toBe("INVALID_SCAFFOLD_PATH");
  });

  test("single-call install, update, uninstall, rollback, setEnabled and setGrants work through AddonAdminPort", async () => {
    const runtime = await makeRuntime();
    const manager = createPreparedHandleManager();
    const port = manager.createPort("cmd-single", [], runtime);

    const installed = (
      await port.install({ spec: "@community/one", trust: true, grantEnv: ["TOKEN"] })
    )._unsafeUnwrap();
    expect(installed.packageName).toBe("@community/one");
    expect(port.list()._unsafeUnwrap()).toEqual([]);

    const updated = (await port.update())._unsafeUnwrap();
    expect(updated).toEqual([]);

    (await port.setEnabled("@community/one", false))._unsafeUnwrap();
    expect((await port.setGrants("@community/missing", { env: [] }))._unsafeUnwrapErr().code).toBe(
      "ADDON_NOT_INSTALLED",
    );

    (await port.uninstall("@community/one"))._unsafeUnwrap();
    const rolled = (await port.rollback())._unsafeUnwrap();
    expect(rolled.generation).toBe(1);
  });
});
