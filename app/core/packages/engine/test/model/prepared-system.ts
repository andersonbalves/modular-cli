import { createLifecycleStore } from "../support/lifecycle-store.js";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import type { AddonAdminPort, PreparedOperation } from "@modular-cli/module-api";
import { createFsCliHome } from "../../src/adapters/outbound/filesystem/fs-cli-home.js";
import { readCurrentGeneration } from "../../src/adapters/outbound/filesystem/generations-fs.js";
import { takeResourceLocks } from "../../src/adapters/outbound/filesystem/lock-file.js";
import type { ManifestInspector } from "../../src/adapters/outbound/inspection/manifest-inspector.js";
import type { NpmClient } from "../../src/adapters/outbound/registry/npm-client.js";
import {
  createPreparedHandleManager,
  type AddonWriteRuntime,
} from "../../src/application/addons/addon-admin.js";
import { homePathsOf } from "../../src/domain/home/cli-home-layout.js";
import { testPolicy } from "../../src/domain/policy/policy-fixtures.js";

export const OWNERS = ["A", "B"] as const;
export type Owner = (typeof OWNERS)[number];

/** One-shot faults, armed by a command right before the operation that should hit them. */
export interface Faults {
  npmInstall: boolean;
  loadAbort: boolean;
  loadCommit: boolean;
}

export interface Observation {
  readonly lock: "free" | "held";
  readonly staging: number;
  readonly generation: number | undefined;
}

export interface PreparedSystem {
  readonly faults: Faults;
  /** Handles in the order they were prepared; the model uses the same indexes. */
  readonly handles: PreparedOperation[];
  readonly port: (owner: Owner) => AddonAdminPort;
  readonly cleanup: (owner: Owner) => Promise<void>;
  readonly abort: (requester: Owner, index: number) => Promise<Result<void, CliError>>;
  readonly observe: () => Promise<Observation>;
  readonly dispose: () => Promise<void>;
}

const PACKAGE = "@community/demo";

const fakeNpm = (faults: Faults): NpmClient => ({
  async view() {
    return ok([{ version: "1.0.0", peerDependencies: { "@modular-cli/sdk": "^0.1.0" } }]);
  },
  async install(generationDir) {
    if (faults.npmInstall) return err(cliError.internal("NPM_FAILED", "npm falhou."));
    const pkgDir = join(generationDir, "node_modules", ...PACKAGE.split("/"));
    await mkdir(pkgDir, { recursive: true });
    await writeFile(
      join(pkgDir, "package.json"),
      JSON.stringify({ name: PACKAGE, version: "1.0.0" }),
    );
    await writeFile(
      join(generationDir, "package.json"),
      JSON.stringify({ name: "modular-cli-addons", dependencies: { [PACKAGE]: "1.0.0" } }),
    );
    await writeFile(
      join(generationDir, "package-lock.json"),
      JSON.stringify({
        lockfileVersion: 3,
        packages: {
          [`node_modules/${PACKAGE}`]: {
            version: "1.0.0",
            resolved: `https://registry.npmjs.org/${PACKAGE}/-/1.0.0.tgz`,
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
});

const inspector: ManifestInspector = {
  async inspect() {
    return ok({
      id: "demo",
      apiVersion: 1,
      description: "Test",
      commandPrefix: "t",
      commands: [{ path: ["t", "go"], summary: "Go", args: [], options: [] }],
      permissions: { env: ["TOKEN"] },
      configFields: [],
    });
  },
};

/** The real prepared-handle manager over an isolated CLI home. */
export const createPreparedSystem = async (): Promise<PreparedSystem> => {
  const root = await mkdtemp(join(tmpdir(), "model-"));
  const paths = homePathsOf(root);
  for (const dir of [paths.addonsDir, paths.locksDir, paths.stateDir]) {
    await mkdir(dir, { recursive: true });
  }
  const faults: Faults = { npmInstall: false, loadAbort: false, loadCommit: false };
  const lockMetadata = (command: string) => ({
    pid: process.pid,
    hostname: "host",
    startedAt: "2026-01-01T00:00:00.000Z",
    command,
  });
  const npm = fakeNpm(faults);
  const runtime: AddonWriteRuntime = {
    home: createFsCliHome(paths, { now: () => 1_700_000_000_000 }),
    policy: testPolicy,
    cliVersion: "0.1.0",
    hostSdkVersion: "0.1.0",
    now: () => "2026-01-01T00:00:00.000Z",
    lockMetadata,
    getStore: async () => createLifecycleStore(paths),
    getNpm: async () => npm,
    getInspector: async () => inspector,
  };
  const manager = createPreparedHandleManager({
    loadCommitFlow: async () => {
      if (faults.loadCommit) throw new Error("commit flow indisponível");
      return import("../../src/application/addons/flows/commit/commit.flow.js");
    },
    loadAbort: async () => {
      if (faults.loadAbort) throw new Error("abort indisponível");
      return (await import("../../src/application/addons/abort-prepared.js")).abortPrepared;
    },
  });
  const ports = new Map(OWNERS.map((owner) => [owner, manager.createPort(owner, [], runtime)]));
  const handles: PreparedOperation[] = [];
  const port = (owner: Owner) => ports.get(owner)!;

  return {
    faults,
    handles,
    port,
    cleanup: (owner) => manager.cleanupOwner(owner),
    abort: async (requester, index) => await port(requester).abort(handles[index]!),
    async observe() {
      const probe = await takeResourceLocks(paths.locksDir, ["addons"], lockMetadata("probe"));
      if (probe.isOk()) await probe.value.release();
      const entries = await readdir(paths.generationsDir).catch(() => []);
      return {
        lock: probe.isOk() ? "free" : "held",
        staging: entries.filter((name) => name.endsWith(".tmp")).length,
        generation: await readCurrentGeneration(paths.currentPointer),
      };
    },
    async dispose() {
      await Promise.all(OWNERS.map((owner) => manager.cleanupOwner(owner)));
      await rm(root, { recursive: true, force: true });
    },
  };
};
