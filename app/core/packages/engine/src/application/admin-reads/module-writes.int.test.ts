import { createLifecycleStore } from "../../../test/support/lifecycle-store.js";
import { access, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import type { AddonAdminPort, PreparedOperation } from "@modular-cli/module-api";
import { afterEach, describe, expect, test } from "vitest";
import type { CommandSource } from "../../domain/discovery/source.js";
import { homePathsOf } from "../../domain/home/cli-home-layout.js";
import { testPolicy } from "../../domain/policy/policy-fixtures.js";
import { createFsCliHome } from "../../adapters/outbound/filesystem/fs-cli-home.js";
import { readCurrentGeneration } from "../../adapters/outbound/filesystem/generations-fs.js";
import type { ManifestInspector } from "../../adapters/outbound/inspection/manifest-inspector.js";
import type { NpmClient } from "../../adapters/outbound/registry/npm-client.js";
import { takeResourceLocks } from "../../adapters/outbound/filesystem/lock-file.js";
import { writeScaffoldProject } from "../../adapters/outbound/filesystem/scaffold-writer.js";
import {
  createPreparedHandleManager,
  type AddonWriteRuntime,
  type PreparedHandleLoaders,
} from "../addons/addon-admin.js";

const directories: string[] = [];
const makeTempDir = async (prefix: string) => {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  directories.push(dir);
  return dir;
};

afterEach(async () => {
  await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const makeRuntime = async (): Promise<AddonWriteRuntime & { publish(version: string): void }> => {
  const versions = ["1.0.0"];
  const root = await makeTempDir("mod-writes-");
  const paths = homePathsOf(root);
  await mkdir(paths.addonsDir, { recursive: true });
  await mkdir(paths.locksDir, { recursive: true });
  await mkdir(paths.stateDir, { recursive: true });
  const home = createFsCliHome(paths, { now: () => 1_700_000_000_000 });

  const npm: NpmClient = {
    async view() {
      return ok(
        versions.map((version) => ({
          version,
          peerDependencies: { "@modular-cli/sdk": "^0.1.0" },
        })),
      );
    },
    async install(generationDir, specs) {
      const name = specs[0]!.replace(/@[^@]+$/, "");
      const version = specs[0]!.slice(name.length + 1);
      const pkgDir = join(generationDir, "node_modules", ...name.split("/"));
      await mkdir(pkgDir, { recursive: true });
      await writeFile(join(pkgDir, "package.json"), JSON.stringify({ name, version }));
      await writeFile(
        join(generationDir, "package.json"),
        JSON.stringify({ name: "modular-cli-addons", dependencies: { [name]: version } }),
      );
      await writeFile(
        join(generationDir, "package-lock.json"),
        JSON.stringify({
          lockfileVersion: 3,
          packages: {
            [`node_modules/${name}`]: {
              version,
              resolved: `https://registry.npmjs.org/${name}/-/${version}.tgz`,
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
    publish: (version) => versions.push(version),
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
    getStore: async () => createLifecycleStore(home.paths),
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

const lockIsFree = async (runtime: AddonWriteRuntime) => {
  const lock = await takeResourceLocks(
    runtime.home.paths.locksDir,
    ["addons"],
    runtime.lockMetadata("probe"),
  );
  if (lock.isErr()) return false;
  await lock.value.release();
  return true;
};

const activeFiles = async (runtime: AddonWriteRuntime) => {
  const { paths } = runtime.home;
  const read = (file: string) => readFile(file, "utf8").catch(() => undefined);
  return Promise.all([paths.currentPointer, paths.addonsStateFile, paths.manifestCache].map(read));
};

/** Counts how often each prepared operation is really cleaned up. */
const countingManager = (loadCommitFlow?: PreparedHandleLoaders["loadCommitFlow"]) => {
  const calls = { commitLoads: 0, cleanups: 0 };
  const manager = createPreparedHandleManager({
    loadCommitFlow: async () => {
      calls.commitLoads += 1;
      return (loadCommitFlow ?? (() => import("../addons/flows/commit/commit.flow.js")))();
    },
    loadAbort: async () => {
      const { abortPrepared } = await import("../addons/abort-prepared.js");
      return async (transaction) => {
        calls.cleanups += 1;
        return abortPrepared(transaction);
      };
    },
  });
  return { manager, calls };
};

const unavailable = () => Promise.reject(new Error("commit.flow indisponível"));

const codeOf = <T>(result: Result<T, CliError>) =>
  result.isErr() ? `${result.error.category}/${result.error.code}` : "ok";

const INVALID = "CONFLICT/INVALID_PREPARED_OPERATION";

describe.each(["install", "update"] as const)("REQ-MOD-06 ownership of a prepared %s", (kind) => {
  const prepare = async (port: AddonAdminPort): Promise<PreparedOperation> => {
    if (kind === "install") {
      return (await port.prepareInstall({ spec: "@community/next" }))._unsafeUnwrap();
    }
    return (await port.prepareUpdate("@community/base"))._unsafeUnwrap()!;
  };

  /** A home with one committed addon that has a newer version available. */
  const setup = async () => {
    const runtime = await makeRuntime();
    const seed = createPreparedHandleManager().createPort("seed", [], runtime);
    (await seed.install({ spec: "@community/base", trust: true }))._unsafeUnwrap();
    runtime.publish("1.1.0");
    return runtime;
  };

  test("competing commits: one wins and the contender releases nothing", async () => {
    const runtime = await setup();
    const { manager, calls } = countingManager();
    const port = manager.createPort("cmd", [], runtime);
    const prepared = await prepare(port);

    const results = await Promise.all([
      port.commit(prepared, { trust: true }),
      port.commit(prepared, { trust: true }),
    ]);
    expect(results.map(codeOf)).toEqual(["ok", INVALID]);
    expect(calls).toEqual({ commitLoads: 1, cleanups: 0 });
    expect(await lockIsFree(runtime)).toBe(true);
  });

  test("a foreign command cannot finalize the handle, before or during commit", async () => {
    const runtime = await setup();
    const { manager, calls } = countingManager();
    const owner = manager.createPort("cmd", [], runtime);
    const foreign = manager.createPort("other", [], runtime);
    const prepared = await prepare(owner);

    expect(codeOf(await foreign.abort(prepared))).toBe(INVALID);
    expect(codeOf(await foreign.commit(prepared, { trust: true }))).toBe(INVALID);
    expect(await lockIsFree(runtime)).toBe(false);

    const committing = owner.commit(prepared, { trust: true });
    expect(codeOf(await foreign.abort(prepared))).toBe(INVALID);
    await manager.cleanupOwner("other");
    expect(codeOf(await owner.abort(prepared))).toBe("ok");
    await manager.cleanupOwner("cmd");
    expect(codeOf(await committing)).toBe("ok");
    expect(calls.cleanups).toBe(0);
  });

  test("repeated abort and cleanup release once without the commit flow", async () => {
    const runtime = await setup();
    const before = await activeFiles(runtime);
    const { manager, calls } = countingManager(unavailable);
    const port = manager.createPort("cmd", [], runtime);
    const prepared = await prepare(port);

    const repeated = await Promise.all([
      port.abort(prepared),
      manager.cleanupOwner("cmd"),
      port.abort(prepared),
    ]);
    await manager.cleanupOwner("cmd");

    expect(codeOf(repeated[0])).toBe("ok");
    expect(calls).toEqual({ commitLoads: 0, cleanups: 1 });
    expect(await lockIsFree(runtime)).toBe(true);
    expect(await activeFiles(runtime)).toEqual(before);
    expect(codeOf(await port.commit(prepared, { trust: true }))).toBe(INVALID);
  });

  test("an unavailable commit loader is a typed failure that cleans up", async () => {
    const runtime = await setup();
    const before = await activeFiles(runtime);
    const { manager, calls } = countingManager(unavailable);
    const port = manager.createPort("cmd", [], runtime);
    const prepared = await prepare(port);
    const staged = await readdir(runtime.home.paths.generationsDir);

    expect(codeOf(await port.commit(prepared, { trust: true }))).toBe(
      "INTERNAL/UNEXPECTED_FAILURE",
    );
    await manager.cleanupOwner("cmd");

    expect(calls.cleanups).toBe(1);
    expect(await lockIsFree(runtime)).toBe(true);
    expect(await activeFiles(runtime)).toEqual(before);
    expect(await readdir(runtime.home.paths.generationsDir)).toHaveLength(staged.length - 1);
    expect(codeOf(await port.commit(prepared, { trust: true }))).toBe(INVALID);
  });

  test("commit uses the dependencies retained by prepare", async () => {
    const runtime = await setup();
    let available = true;
    const port = createPreparedHandleManager().createPort("cmd", [], {
      ...runtime,
      getNpm: () => (available ? runtime.getNpm() : unavailable()),
      getInspector: () => (available ? runtime.getInspector() : unavailable()),
    });
    const prepared = await prepare(port);
    available = false;

    expect(codeOf(await port.commit(prepared, { trust: true }))).toBe("ok");
  });

  test("a dependency that fails to load resolves as a CliError and holds nothing", async () => {
    const runtime = await setup();
    const port = createPreparedHandleManager().createPort("cmd", [], {
      ...runtime,
      getNpm: unavailable,
    });
    const result =
      kind === "install"
        ? await port.prepareInstall({ spec: "@community/next" })
        : await port.prepareUpdate("@community/base");

    expect(codeOf(result)).toBe("INTERNAL/UNEXPECTED_FAILURE");
    expect(await lockIsFree(runtime)).toBe(true);
  });
});

test("REQ-MOD-06 a failed cleanup is reported apart from the loader failure", async () => {
  const runtime = await makeRuntime();
  const manager = createPreparedHandleManager({
    loadCommitFlow: unavailable,
    loadAbort: async () => {
      const { abortPrepared } = await import("../addons/abort-prepared.js");
      return async (transaction) => [...(await abortPrepared(transaction)), "staging" as const];
    },
  });
  const port = manager.createPort("cmd", [], runtime);
  const prepared = (await port.prepareInstall({ spec: "@community/demo" }))._unsafeUnwrap();

  const error = (await port.commit(prepared, { trust: true }))._unsafeUnwrapErr();

  expect(error.details).toEqual({ cleanupFailures: "staging" });
  expect(error.cause).toEqual(new Error("commit.flow indisponível"));
});

test("REQ-MOD-06 a rebuild failure keeps the generation, consumes the handle and allows rollback", async () => {
  const runtime = await makeRuntime();
  const npm = await runtime.getNpm();
  const manager = createPreparedHandleManager();
  const port = manager.createPort("cmd", [], {
    ...runtime,
    // Makes the fake registry trusted, so `@acme/skills` is official and runs its install script.
    policy: { ...runtime.policy, trustedRegistries: ["registry.npmjs.org"] },
    getNpm: async () => ({
      ...npm,
      rebuild: async () => err(cliError.internal("NPM_FAILED", "rebuild failed")),
    }),
  });
  (await port.install({ spec: "@community/base", trust: true }))._unsafeUnwrap();
  const prepared = (await port.prepareInstall({ spec: "@acme/skills" }))._unsafeUnwrap();

  expect(codeOf(await port.commit(prepared))).toBe("INTERNAL/INSTALL_SCRIPTS_FAILED");
  await manager.cleanupOwner("cmd");

  expect(await readCurrentGeneration(runtime.home.paths.currentPointer)).toBe(2);
  expect(codeOf(await port.commit(prepared))).toBe(INVALID);
  expect(await lockIsFree(runtime)).toBe(true);
  expect((await port.rollback())._unsafeUnwrap().generation).toBe(1);
});

// Characterization before the projection, the handle registry and the write orchestration are
// separated (REQ-GATE-12): these results must stay identical across the refactor.
describe("characterization of the addon administration port", () => {
  const source = (overrides: Partial<CommandSource>): CommandSource => ({
    kind: "installed",
    packageName: "@community/a",
    addonId: "a",
    trustTier: "community",
    declared: { env: ["TOKEN"] },
    effective: { auth: false, env: [], spawn: [] },
    aboveCeiling: [],
    manifest: {} as CommandSource["manifest"],
    enabled: true,
    cache: { status: "valid" },
    ...overrides,
  });

  test("REQ-MOD-03 list() projects every installed source in order and omits absent fields", async () => {
    const runtime = await makeRuntime();
    const installed = [
      source({
        packageName: "@community/z",
        version: "2.0.0",
        origin: "registry",
        installSource: "@community/z@^2",
        installedAt: "2026-01-01T00:00:00.000Z",
        grantedEnv: ["TOKEN"],
        effective: { auth: false, env: ["TOKEN"], spawn: [] },
      }),
      source({
        packageName: "@community/a",
        enabled: false,
        cache: { status: "invalid", errorCode: "UNSUPPORTED_API_VERSION" },
      }),
    ];
    const port = createPreparedHandleManager().createPort("cmd", installed, runtime);

    expect(port.list()._unsafeUnwrap()).toEqual([
      {
        packageName: "@community/z",
        version: "2.0.0",
        origin: "registry",
        source: "@community/z@^2",
        trustTier: "community",
        enabled: true,
        installedAt: "2026-01-01T00:00:00.000Z",
        declared: { env: ["TOKEN"] },
        granted: { env: ["TOKEN"], spawn: [] },
        effective: { auth: false, env: ["TOKEN"], spawn: [] },
        cache: { status: "valid" },
      },
      {
        packageName: "@community/a",
        version: "",
        origin: "registry",
        trustTier: "community",
        enabled: false,
        declared: { env: ["TOKEN"] },
        granted: { env: [], spawn: [] },
        effective: { auth: false, env: [], spawn: [] },
        cache: { status: "invalid", errorCode: "UNSUPPORTED_API_VERSION" },
      },
    ]);
  });

  test("REQ-MOD-05 handle ids follow one sequence per manager and previews keep their shape", async () => {
    const runtime = await makeRuntime();
    const manager = createPreparedHandleManager();
    const first = manager.createPort("cmd-A", [], runtime);
    const second = manager.createPort("cmd-B", [], runtime);

    const a = (await first.prepareInstall({ spec: "@community/demo" }))._unsafeUnwrap();
    await first.abort(a);
    const b = (await second.prepareInstall({ spec: "@community/demo" }))._unsafeUnwrap();
    await second.abort(b);

    expect([a.id, b.id]).toEqual(["prep-1", "prep-2"]);
    expect(b).toEqual({
      id: "prep-2",
      operation: a.operation,
      previews: [
        {
          packageName: "@community/demo",
          version: "1.0.0",
          trustTier: "community",
          origin: "registry",
          resolvedHost: "registry.npmjs.org",
          declared: { env: ["TOKEN"] },
          effective: { auth: false, env: [], spawn: [] },
          ceiling: a.previews[0]!.ceiling,
          existingGrant: [],
          existingSpawnGrant: [],
          requiresConsent: true,
        },
      ],
    });
  });

  test("REQ-MOD-06 commit rejects an unknown handle and abort treats it as already closed", async () => {
    const runtime = await makeRuntime();
    const port = createPreparedHandleManager().createPort("cmd", [], runtime);
    const unknown: PreparedOperation = { id: "prep-99", operation: "install", previews: [] };

    expect(codeOf(await port.commit(unknown, { trust: true }))).toBe(INVALID);
    expect(codeOf(await port.abort(unknown))).toBe("ok");
  });
});
