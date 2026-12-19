import { createLifecycleStore } from "../../../test/support/lifecycle-store.js";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cliError, err, ok } from "@modular-cli/sdk";
import { afterEach, describe, expect, test, vi } from "vitest";
import { homePathsOf } from "../../domain/home/cli-home-layout.js";
import { testPolicy } from "../../domain/policy/policy-fixtures.js";
import type { Policy } from "../../domain/policy/policy.js";
import { createFsCliHome } from "../../adapters/outbound/filesystem/fs-cli-home.js";
import { readCurrentGeneration } from "../../adapters/outbound/filesystem/generations-fs.js";
import type { ManifestInspector } from "../../adapters/outbound/inspection/manifest-inspector.js";
import type { NpmClient } from "../../adapters/outbound/registry/npm-client.js";
import { abortPrepared } from "./abort-prepared.js";
import { commitPrepared } from "./flows/commit/commit.flow.js";
import { prepareInstall, type AddonLifecycleDeps } from "./flows/prepare/prepare.flow.js";

const directories: string[] = [];
const makeTempHome = async () => {
  const root = await mkdtemp(join(tmpdir(), "addon-prep-commit-"));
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

const stubInspector: ManifestInspector = {
  inspect: async ({ packageName }) =>
    ok({
      id: packageName.replace(/^@[^/]+\//, ""),
      apiVersion: 1,
      description: "Test addon",
      commandPrefix: "fx",
      commands: [{ path: ["fx", "run"], summary: "Run", args: [], options: [] }],
      permissions: { env: ["A"] },
      configFields: [],
    }),
};

const makeFakeNpm = (resolvedUrl: string, rebuildResult: "ok" | "fail" = "ok") => {
  const rebuildCalls: { dir: string; packages: readonly string[] }[] = [];
  const installCalls: string[][] = [];
  const viewCalls: string[] = [];

  const npm: NpmClient = {
    async view(packageName) {
      viewCalls.push(packageName);
      return ok([{ version: "1.0.0", peerDependencies: { "@modular-cli/sdk": "^0.1.0" } }]);
    },
    async install(generationDir, specs) {
      installCalls.push([...specs]);
      const pkgName = specs[0]!.replace(/@[^@]+$/, "");
      const pkgDir = join(generationDir, "node_modules", ...pkgName.split("/"));
      await mkdir(pkgDir, { recursive: true });
      await writeFile(
        join(pkgDir, "package.json"),
        JSON.stringify({
          name: pkgName,
          version: "1.0.0",
          peerDependencies: { "@modular-cli/sdk": "^0.1.0" },
        }),
      );
      await writeFile(
        join(generationDir, "package.json"),
        JSON.stringify({ name: "modular-cli-addons", dependencies: { [pkgName]: "1.0.0" } }),
      );
      await writeFile(
        join(generationDir, "package-lock.json"),
        JSON.stringify({
          lockfileVersion: 3,
          packages: {
            [`node_modules/${pkgName}`]: {
              version: "1.0.0",
              resolved: resolvedUrl,
              integrity: "sha512-abc",
            },
          },
        }),
      );
      return ok(undefined);
    },
    async uninstall() {
      return ok(undefined);
    },
    async rebuild(generationDir, packages) {
      rebuildCalls.push({ dir: generationDir, packages });
      if (rebuildResult === "fail") {
        return err(cliError.internal("NPM_FAILED", "rebuild failed"));
      }
      return ok(undefined);
    },
  };

  return { npm, rebuildCalls, installCalls, viewCalls };
};

const spawnInspector: ManifestInspector = {
  inspect: async (input) => {
    const base = (await stubInspector.inspect(input))._unsafeUnwrap();
    return ok({ ...base, permissions: { env: ["A"], spawn: ["devin"] } });
  },
};

const makeDeps = (
  home: ReturnType<typeof createFsCliHome>,
  policy: Policy,
  npm: NpmClient,
  inspector: ManifestInspector = stubInspector,
): AddonLifecycleDeps => ({
  home,
  store: createLifecycleStore(home.paths),
  policy,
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

describe("REQ-INST-02 policy gates before npm and after staging", () => {
  test("blocks install before contacting npm when allowAddonInstall is false", async () => {
    const home = await makeTempHome();
    const { npm, viewCalls, installCalls } = makeFakeNpm("https://registry.acme.test/a.tgz");
    const deps = makeDeps(home, { ...testPolicy, allowAddonInstall: false }, npm);

    const result = await prepareInstall(deps, { spec: "@acme/skills" });
    expect(result._unsafeUnwrapErr().code).toBe("ADDON_INSTALL_DISABLED");
    expect(viewCalls).toEqual([]);
    expect(installCalls).toEqual([]);
  });

  test("blocks unknown package before contacting npm when allowCommunityAddons is false", async () => {
    const home = await makeTempHome();
    const { npm, viewCalls, installCalls } = makeFakeNpm("https://registry.npmjs.org/x.tgz");
    const deps = makeDeps(home, { ...testPolicy, allowCommunityAddons: false }, npm);

    const result = await prepareInstall(deps, { spec: "@community/x" });
    expect(result._unsafeUnwrapErr().code).toBe("COMMUNITY_ADDONS_DISABLED");
    expect(viewCalls).toEqual([]);
    expect(installCalls).toEqual([]);
  });

  test("blocks a catalog package resolved from an untrusted host after staging before consent or commit", async () => {
    const home = await makeTempHome();
    const { npm } = makeFakeNpm("https://evil.example/@acme/skills/-/skills-1.0.0.tgz");
    const deps = makeDeps(home, { ...testPolicy, allowCommunityAddons: false }, npm);

    const result = await prepareInstall(deps, { spec: "@acme/skills" });
    expect(result._unsafeUnwrapErr().code).toBe("COMMUNITY_ADDONS_DISABLED");
    expect(await readCurrentGeneration(home.paths.currentPointer)).toBeUndefined();
  });

  test("REQ-INST-13: catalog package resolved from untrusted host is classified as community and requires consent", async () => {
    const home = await makeTempHome();
    const { npm } = makeFakeNpm("https://evil.example/@acme/skills/-/skills-1.0.0.tgz");
    const deps = makeDeps(home, testPolicy, npm);

    const prepared = (await prepareInstall(deps, { spec: "@acme/skills" }))._unsafeUnwrap();
    expect(prepared.items[0]?.trustTier).toBe("community");
    expect(prepared.items[0]?.requiresConsent).toBe(true);

    const denied = await commitPrepared(deps, prepared, {});
    expect(denied._unsafeUnwrapErr().code).toBe("CONSENT_REQUIRED");
    expect(await readCurrentGeneration(home.paths.currentPointer)).toBeUndefined();
  });

  test("REQ-INST-04: rejected install on a non-empty home leaves current, state and cache byte-for-byte unchanged and removes .tmp", async () => {
    const home = await makeTempHome();
    const { npm } = makeFakeNpm("https://registry.acme.test/@acme/skills/-/skills-1.0.0.tgz");
    const deps = makeDeps(home, testPolicy, npm);

    const first = (await prepareInstall(deps, { spec: "@acme/skills" }))._unsafeUnwrap();
    (await commitPrepared(deps, first))._unsafeUnwrap();

    const currentBefore = await readFile(home.paths.currentPointer, "utf8");
    const stateBefore = await readFile(home.paths.addonsStateFile, "utf8");
    const cacheBefore = await readFile(home.paths.manifestCache, "utf8");

    const communityNpm = makeFakeNpm("https://registry.npmjs.org/@community/x/-/x-1.0.0.tgz").npm;
    const communityDeps = makeDeps(home, testPolicy, communityNpm);
    const second = (await prepareInstall(communityDeps, { spec: "@community/x" }))._unsafeUnwrap();
    const denied = await commitPrepared(communityDeps, second, {});
    expect(denied._unsafeUnwrapErr().code).toBe("CONSENT_REQUIRED");

    expect(await readFile(home.paths.currentPointer, "utf8")).toBe(currentBefore);
    expect(await readFile(home.paths.addonsStateFile, "utf8")).toBe(stateBefore);
    expect(await readFile(home.paths.manifestCache, "utf8")).toBe(cacheBefore);
    const { readdir } = await import("node:fs/promises");
    const entries = await readdir(home.paths.generationsDir);
    expect(entries.some((e) => e.endsWith(".tmp"))).toBe(false);
  });
});

describe("REQ-INST-07 spawn consent", () => {
  const prepareCommunity = async () => {
    const home = await makeTempHome();
    const { npm } = makeFakeNpm("https://registry.npmjs.org/@community/x/-/x-1.0.0.tgz");
    const deps = makeDeps(home, testPolicy, npm, spawnInspector);
    const prepared = (await prepareInstall(deps, { spec: "@community/x" }))._unsafeUnwrap();
    return { deps, prepared, home };
  };
  const stateOf = async (home: ReturnType<typeof createFsCliHome>) =>
    JSON.parse(await readFile(home.paths.addonsStateFile, "utf8")) as {
      addons: Record<string, { grants: { env: string[]; spawn: string[] } }>;
    };

  test("the preview names the executables the addon declares", async () => {
    const { prepared } = await prepareCommunity();
    expect(prepared.items[0]?.declared.spawn).toEqual(["devin"]);
    expect(await abortPrepared(prepared)).toEqual([]);
  });

  test("--trust --grant-spawn records the executable", async () => {
    const { deps, prepared, home } = await prepareCommunity();
    const [view] = (
      await commitPrepared(deps, prepared, { trust: true, grantEnv: ["A"], grantSpawn: ["devin"] })
    )._unsafeUnwrap();
    expect(view?.effective.spawn).toEqual(["devin"]);
    expect((await stateOf(home)).addons["@community/x"]?.grants.spawn).toEqual(["devin"]);
  });

  test("--trust alone commits with spawn: [] and the view says devin is declared but not granted", async () => {
    const { deps, prepared, home } = await prepareCommunity();
    const [view] = (await commitPrepared(deps, prepared, { trust: true }))._unsafeUnwrap();
    expect(view?.declared.spawn).toEqual(["devin"]);
    expect(view?.effective.spawn).toEqual([]);
    expect((await stateOf(home)).addons["@community/x"]?.grants.spawn).toEqual([]);
  });
});

describe("REQ-INST-06 post-commit installScripts allowlist", () => {
  test("community addons never trigger npm rebuild", async () => {
    const home = await makeTempHome();
    const { npm, rebuildCalls } = makeFakeNpm(
      "https://registry.npmjs.org/@community/x/-/x-1.0.0.tgz",
    );
    const deps = makeDeps(home, testPolicy, npm);

    const prepared = (await prepareInstall(deps, { spec: "@community/x" }))._unsafeUnwrap();
    expect(prepared.items[0]?.trustTier).toBe("community");

    const committed = (
      await commitPrepared(deps, prepared, { trust: true, grantEnv: ["A"] })
    )._unsafeUnwrap();
    expect(committed[0]?.packageName).toBe("@community/x");
    expect(rebuildCalls).toEqual([]);
  });

  test("official addon runs npm rebuild only for its allowlisted installScripts after commit", async () => {
    const home = await makeTempHome();
    const { npm, rebuildCalls } = makeFakeNpm(
      "https://registry.acme.test/@acme/skills/-/skills-1.0.0.tgz",
    );
    const deps = makeDeps(home, testPolicy, npm);

    const prepared = (await prepareInstall(deps, { spec: "@acme/skills" }))._unsafeUnwrap();
    expect(prepared.items[0]?.trustTier).toBe("official");

    const committed = (await commitPrepared(deps, prepared))._unsafeUnwrap();
    expect(committed[0]?.packageName).toBe("@acme/skills");
    expect(rebuildCalls).toHaveLength(1);
    expect(rebuildCalls[0]?.packages).toEqual(["esbuild"]);
    expect(await readCurrentGeneration(home.paths.currentPointer)).toBe(1);
  });

  test("rebuild failure returns INSTALL_SCRIPTS_FAILED with rollback hint while keeping the commit", async () => {
    const home = await makeTempHome();
    const { npm, rebuildCalls } = makeFakeNpm(
      "https://registry.acme.test/@acme/skills/-/skills-1.0.0.tgz",
      "fail",
    );
    const deps = makeDeps(home, testPolicy, npm);

    const prepared = (await prepareInstall(deps, { spec: "@acme/skills" }))._unsafeUnwrap();
    const result = await commitPrepared(deps, prepared);
    const error = result._unsafeUnwrapErr();

    expect(error.code).toBe("INSTALL_SCRIPTS_FAILED");
    expect(error.hint).toContain("addon rollback");
    expect(rebuildCalls).toHaveLength(1);
    // Commit MUST be kept
    expect(await readCurrentGeneration(home.paths.currentPointer)).toBe(1);
    expect(await readFile(home.paths.addonsStateFile, "utf8")).toContain("@acme/skills");
  });
});

// Keep vi import referenced if needed later
void vi;
