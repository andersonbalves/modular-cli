import { createLifecycleStore } from "../../../test/support/lifecycle-store.js";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cliError, err, ok } from "@modular-cli/sdk";
import { afterEach, describe, expect, test } from "vitest";
import { homePathsOf } from "../../domain/home/cli-home-layout.js";
import { decodeSecrets } from "../../domain/home/decode-secrets.js";
import { decodeState } from "../../domain/home/decode-state.js";
import { testPolicy } from "../../domain/policy/policy-fixtures.js";
import { createFsCliHome } from "../../adapters/outbound/filesystem/fs-cli-home.js";
import { readCurrentGeneration } from "../../adapters/outbound/filesystem/generations-fs.js";
import type { ManifestInspector } from "../../adapters/outbound/inspection/manifest-inspector.js";
import type { NpmClient } from "../../adapters/outbound/registry/npm-client.js";
import { writeSecrets } from "../../adapters/outbound/filesystem/secrets-writer.js";
import { commitPrepared } from "./flows/commit/commit.flow.js";
import { prepareInstall, type AddonLifecycleDeps } from "./flows/prepare/prepare.flow.js";
import { rollbackAddon } from "./flows/rollback/rollback.flow.js";
import { uninstallAddon } from "./flows/uninstall/uninstall.flow.js";
import { prepareUpdate } from "./flows/addon-update/addon-update.flow.js";

const directories: string[] = [];
const makeTempHome = async () => {
  const root = await mkdtemp(join(tmpdir(), "addon-ops-"));
  directories.push(root);
  const paths = homePathsOf(root);
  await mkdir(paths.addonsDir, { recursive: true });
  await mkdir(paths.locksDir, { recursive: true });
  await mkdir(paths.stateDir, { recursive: true });
  return createFsCliHome(paths, { now: () => 1_700_000_000_000 });
};

afterEach(async () => {
  await Promise.all(directories.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

const makeRegistryMock = () => {
  const registryVersions = new Map<string, string[]>([
    ["@community/alpha", ["1.0.0"]],
    ["@community/beta", ["1.0.0"]],
  ]);
  const declaredEnvByVersion = new Map<string, string[]>([
    ["@community/alpha@1.0.0", ["OLD_VAR"]],
    ["@community/alpha@1.1.0", ["OLD_VAR", "NEW_VAR"]],
    ["@community/beta@1.0.0", []],
    ["@community/beta@1.2.0", []],
  ]);

  const npm: NpmClient = {
    async view(packageName) {
      const versions = registryVersions.get(packageName) ?? [];
      return ok(
        versions.map((version) => ({
          version,
          peerDependencies: { "@modular-cli/sdk": "^0.1.0" },
        })),
      );
    },
    async install(generationDir, specs) {
      const pkgFile = join(generationDir, "package.json");
      const lockFile = join(generationDir, "package-lock.json");
      const pkgJson = JSON.parse(await readFile(pkgFile, "utf8")) as {
        name: string;
        dependencies: Record<string, string>;
      };
      let lockJson: { lockfileVersion: number; packages: Record<string, unknown> };
      try {
        lockJson = JSON.parse(await readFile(lockFile, "utf8")) as {
          lockfileVersion: number;
          packages: Record<string, unknown>;
        };
      } catch {
        lockJson = { lockfileVersion: 3, packages: {} };
      }

      for (const spec of specs) {
        const at = spec.lastIndexOf("@");
        const name = spec.slice(0, at);
        const version = spec.slice(at + 1);
        pkgJson.dependencies[name] = version;
        lockJson.packages[`node_modules/${name}`] = {
          version,
          resolved: `https://registry.npmjs.org/${name}/-/${version}.tgz`,
          integrity: `sha512-${version}`,
        };
      }
      for (const [name, version] of Object.entries(pkgJson.dependencies)) {
        const dir = join(generationDir, "node_modules", ...name.split("/"));
        await mkdir(dir, { recursive: true });
        await writeFile(join(dir, "package.json"), JSON.stringify({ name, version }));
      }
      await writeFile(pkgFile, JSON.stringify(pkgJson, null, 2));
      await writeFile(lockFile, JSON.stringify(lockJson, null, 2));
      return ok(undefined);
    },
    async uninstall(generationDir, packageNames) {
      const pkgFile = join(generationDir, "package.json");
      const lockFile = join(generationDir, "package-lock.json");
      const pkgJson = JSON.parse(await readFile(pkgFile, "utf8")) as {
        name: string;
        dependencies: Record<string, string>;
      };
      const lockJson = JSON.parse(await readFile(lockFile, "utf8")) as {
        lockfileVersion: number;
        packages: Record<string, unknown>;
      };
      for (const name of packageNames) {
        delete pkgJson.dependencies[name];
        delete lockJson.packages[`node_modules/${name}`];
      }
      await writeFile(pkgFile, JSON.stringify(pkgJson, null, 2));
      await writeFile(lockFile, JSON.stringify(lockJson, null, 2));
      return ok(undefined);
    },
    async rebuild() {
      return ok(undefined);
    },
  };

  const inspector: ManifestInspector = {
    async inspect({ packageDir, packageName }) {
      const pkg = JSON.parse(await readFile(join(packageDir, "package.json"), "utf8")) as {
        version: string;
      };
      const env = declaredEnvByVersion.get(`${packageName}@${pkg.version}`) ?? [];
      return ok({
        id: packageName.replace(/^@[^/]+\//, ""),
        apiVersion: 1,
        description: packageName,
        commandPrefix: packageName.replace(/^@[^/]+\//, ""),
        commands: [
          {
            path: [packageName.replace(/^@[^/]+\//, ""), "run"],
            summary: "Run",
            args: [],
            options: [],
          },
        ],
        permissions: { env },
        configFields: [],
      });
    },
  };

  return { npm, inspector, registryVersions };
};

const makeDeps = (
  home: ReturnType<typeof createFsCliHome>,
  npm: NpmClient,
  inspector: ManifestInspector,
): AddonLifecycleDeps => ({
  home,
  store: createLifecycleStore(home.paths),
  policy: testPolicy,
  hostSdkVersion: "0.1.0",
  cliVersion: "0.1.0",
  npm,
  inspector,
  now: () => "2026-01-01T00:00:00.000Z",
  lockMetadata: (command) => ({
    pid: process.pid,
    hostname: "host",
    startedAt: "2026-01-01T00:00:00.000Z",
    command,
  }),
});

describe("REQ-INST-09/10/11 update, uninstall and rollback", () => {
  test("update reports nothing to update when current, updates one or all keeping previous grants, and rollback restores previous generation and state", async () => {
    const home = await makeTempHome();
    const { npm, inspector, registryVersions } = makeRegistryMock();
    const deps = makeDeps(home, npm, inspector);

    // Install alpha@1.0.0 with OLD_VAR granted and beta@1.0.0
    const p1 = (await prepareInstall(deps, { spec: "@community/alpha" }))._unsafeUnwrap();
    (await commitPrepared(deps, p1, { trust: true, grantEnv: ["OLD_VAR"] }))._unsafeUnwrap();

    const p2 = (await prepareInstall(deps, { spec: "@community/beta" }))._unsafeUnwrap();
    (await commitPrepared(deps, p2, { trust: true }))._unsafeUnwrap();

    // Nothing to update -> returns null and leaves pointer unchanged
    const genBefore = await readCurrentGeneration(home.paths.currentPointer);
    const noop = (await prepareUpdate(deps))._unsafeUnwrap();
    expect(noop).toBeNull();
    expect(await readCurrentGeneration(home.paths.currentPointer)).toBe(genBefore);

    // Publish 1.1.0 for alpha (with NEW_VAR) and 1.2.0 for beta
    registryVersions.set("@community/alpha", ["1.0.0", "1.1.0"]);
    registryVersions.set("@community/beta", ["1.0.0", "1.2.0"]);

    // Update all without granting NEW_VAR -> OLD_VAR is kept, NEW_VAR is NOT granted
    const preparedUpdate = (await prepareUpdate(deps))._unsafeUnwrap();
    expect(preparedUpdate).not.toBeNull();
    expect(preparedUpdate!.items).toHaveLength(2);
    const updated = (await commitPrepared(deps, preparedUpdate!, { trust: true }))._unsafeUnwrap();
    const alphaView = updated.find((v) => v.packageName === "@community/alpha");
    expect(alphaView?.version).toBe("1.1.0");
    expect(alphaView?.effective.env).toEqual(["OLD_VAR"]);

    // Rollback restores previous generation, state snapshot, grants and cache
    const genAfterUpdate = await readCurrentGeneration(home.paths.currentPointer);
    const rolled = (await rollbackAddon(deps))._unsafeUnwrap();
    expect(rolled.generation).toBe(genAfterUpdate! - 1);
    expect(await readCurrentGeneration(home.paths.currentPointer)).toBe(rolled.generation);
    const rolledState = decodeState(
      await readFile(home.paths.addonsStateFile, "utf8"),
      home.paths.addonsStateFile,
    ).entries;
    expect(rolledState["@community/alpha"]?.grants.env).toEqual(["OLD_VAR"]);
    const rolledCache = JSON.parse(await readFile(home.paths.manifestCache, "utf8")) as {
      entries: Record<string, { status?: string; key?: { version?: string } }>;
    };
    expect(rolledCache.entries["@community/alpha"]?.status).toBe("valid");
    expect(rolledCache.entries["@community/alpha"]?.key?.version).toBe("1.0.0");
  });

  test("REQ-INST-09: update all is atomic when any addon fails inspection before commit", async () => {
    const home = await makeTempHome();
    const { npm, inspector, registryVersions } = makeRegistryMock();
    const deps = makeDeps(home, npm, inspector);

    const p1 = (await prepareInstall(deps, { spec: "@community/alpha" }))._unsafeUnwrap();
    (await commitPrepared(deps, p1, { trust: true }))._unsafeUnwrap();
    const p2 = (await prepareInstall(deps, { spec: "@community/beta" }))._unsafeUnwrap();
    (await commitPrepared(deps, p2, { trust: true }))._unsafeUnwrap();

    const genBefore = await readCurrentGeneration(home.paths.currentPointer);
    const stateBefore = await readFile(home.paths.addonsStateFile, "utf8");

    registryVersions.set("@community/alpha", ["1.0.0", "1.1.0"]);
    registryVersions.set("@community/beta", ["1.0.0", "1.2.0"]);

    const failingInspector: ManifestInspector = {
      inspect: async (input) => {
        if (input.packageName === "@community/beta") {
          return err(cliError.validation("INVALID_MANIFEST", "Manifesto inválido"));
        }
        return inspector.inspect(input);
      },
    };
    const res = await prepareUpdate({ ...deps, inspector: failingInspector });
    expect(res.isErr()).toBe(true);
    expect(res._unsafeUnwrapErr().code).toBe("INVALID_MANIFEST");
    expect(await readCurrentGeneration(home.paths.currentPointer)).toBe(genBefore);
    expect(await readFile(home.paths.addonsStateFile, "utf8")).toBe(stateBefore);
  });

  test("REQ-INST-02: update rejects community addons before contacting npm when allowCommunityAddons is false", async () => {
    const home = await makeTempHome();
    const { npm, inspector } = makeRegistryMock();
    const deps = makeDeps(home, npm, inspector);

    const p1 = (await prepareInstall(deps, { spec: "@community/alpha" }))._unsafeUnwrap();
    (await commitPrepared(deps, p1, { trust: true }))._unsafeUnwrap();

    let npmCalled = false;
    const spyingNpm: NpmClient = {
      ...npm,
      view: async (...args) => {
        npmCalled = true;
        return npm.view(...args);
      },
      install: async (...args) => {
        npmCalled = true;
        return npm.install(...args);
      },
    };
    const restrictedDeps: AddonLifecycleDeps = {
      ...deps,
      npm: spyingNpm,
      policy: { ...deps.policy, allowCommunityAddons: false },
    };
    const res = await prepareUpdate(restrictedDeps, { packageName: "@community/alpha" });
    expect(res.isErr()).toBe(true);
    expect(res._unsafeUnwrapErr().code).toBe("COMMUNITY_ADDONS_DISABLED");
    expect(npmCalled).toBe(false);
  });

  test("uninstall removes state, cache and secrets while keeping config.yaml; unknown fails with ADDON_NOT_INSTALLED", async () => {
    const home = await makeTempHome();
    const { npm, inspector } = makeRegistryMock();
    const deps = makeDeps(home, npm, inspector);

    const unknownRes = await uninstallAddon(deps, "@community/missing");
    expect(unknownRes._unsafeUnwrapErr().code).toBe("ADDON_NOT_INSTALLED");

    const p1 = (await prepareInstall(deps, { spec: "@community/alpha" }))._unsafeUnwrap();
    (await commitPrepared(deps, p1, { trust: true, grantEnv: ["OLD_VAR"] }))._unsafeUnwrap();

    await writeFile(home.paths.configFile, "addons:\n  alpha:\n    foo: bar\n", "utf8");
    await writeSecrets(home.paths.secretsFile, {
      alpha: { token: "secret-alpha" },
      other: { keep: "ok" },
    });

    const removed = await uninstallAddon(deps, "@community/alpha");
    expect(removed.isOk()).toBe(true);

    // config.yaml kept untouched
    expect(await readFile(home.paths.configFile, "utf8")).toBe("addons:\n  alpha:\n    foo: bar\n");

    // state and cache removed
    const state = decodeState(
      await readFile(home.paths.addonsStateFile, "utf8"),
      home.paths.addonsStateFile,
    ).entries;
    expect(state["@community/alpha"]).toBeUndefined();

    // secrets for alpha removed, unrelated secrets kept
    const secrets = decodeSecrets(
      await readFile(home.paths.secretsFile, "utf8"),
      home.paths.secretsFile,
    ).secrets;
    expect(secrets["alpha"]).toBeUndefined();
    expect(secrets["other"]).toEqual({ keep: "ok" });
  });

  test("rollback fails with NO_ROLLBACK_AVAILABLE when there is no previous generation", async () => {
    const home = await makeTempHome();
    const { npm, inspector } = makeRegistryMock();
    const deps = makeDeps(home, npm, inspector);

    const res = await rollbackAddon(deps);
    expect(res._unsafeUnwrapErr().code).toBe("NO_ROLLBACK_AVAILABLE");
  });
});
