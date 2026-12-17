import { join } from "node:path";
import { cliError, err, ok } from "@modular-cli/sdk";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakeHome } from "../../../../../test/support/fake-home.js";
import { testPolicy } from "../../../../domain/policy/policy-fixtures.js";
import { prepareInstall, type AddonLifecycleDeps } from "./prepare.flow.js";

const release = vi.fn(async () => undefined);
const store = {
  lock: vi.fn(),
  recover: vi.fn(),
  stage: vi.fn(),
  discard: vi.fn(async () => undefined),
};
const npm = { view: vi.fn(), install: vi.fn() };
const inspector = { inspect: vi.fn() };

const NAME = "@community/demo";
const manifest = { id: "demo", permissions: { env: ["HOME"] } };
const staged = { generation: 1, tempDir: "/g/1.tmp", finalDir: "/g/1" };
const stagedFiles = (sdkRange = "^0.1.0") => ({
  [join("/g/1.tmp", "package.json")]: JSON.stringify({ dependencies: { [NAME]: "1.0.0" } }),
  [join("/g/1.tmp", "package-lock.json")]: JSON.stringify({
    packages: {
      [`node_modules/${NAME}`]: { version: "1.0.0", resolved: "https://registry.npmjs.org/x.tgz" },
    },
  }),
  [join("/g/1.tmp", "node_modules", NAME, "package.json")]: JSON.stringify({
    peerDependencies: { "@modular-cli/sdk": sdkRange },
  }),
});

const deps = (files: Record<string, string> = stagedFiles()): AddonLifecycleDeps =>
  ({
    home: fakeHome(files).home,
    policy: testPolicy,
    hostSdkVersion: "0.1.0",
    cliVersion: "0.1.0",
    store,
    npm,
    inspector,
    now: () => "t",
    lockMetadata: () => ({}),
  }) as unknown as AddonLifecycleDeps;

beforeEach(() => {
  vi.clearAllMocks();
  store.lock.mockResolvedValue(ok({ release }));
  store.recover.mockResolvedValue(ok(undefined));
  store.stage.mockResolvedValue(staged);
  npm.view.mockResolvedValue(
    ok([{ version: "1.0.0", peerDependencies: { "@modular-cli/sdk": "^0.1.0" } }]),
  );
  npm.install.mockResolvedValue(ok(undefined));
  inspector.inspect.mockResolvedValue(ok(manifest));
});

describe("REQ-INST-02/13 prepare install", () => {
  test("stages the picked version and returns a transaction awaiting consent", async () => {
    const prepared = (await prepareInstall(deps(), { spec: NAME }))._unsafeUnwrap();
    expect(npm.install).toHaveBeenCalledWith("/g/1.tmp", [`${NAME}@1.0.0`], {});
    expect(prepared.items).toEqual([
      expect.objectContaining({
        packageName: NAME,
        origin: "registry",
        resolvedHost: "registry.npmjs.org",
        trustTier: "community",
        requiresConsent: true,
        declared: manifest.permissions,
      }),
    ]);
    expect(release).not.toHaveBeenCalled();
  });

  test("takes a tarball by path and checks its SDK peer range", async () => {
    const tarball = await prepareInstall(deps(), { spec: "./demo.tgz" });
    expect(tarball._unsafeUnwrap().items[0]).toMatchObject({ origin: "tarball" });
    expect(npm.view).not.toHaveBeenCalled();
    const incompatible = await prepareInstall(deps(stagedFiles("^9.0.0")), { spec: "./demo.tgz" });
    expect(incompatible._unsafeUnwrapErr().code).toBe("NO_COMPATIBLE_VERSION");
  });

  test.each([
    ["the registry view", () => npm.view.mockResolvedValue(err(cliError.network("E", "x")))],
    ["the install", () => npm.install.mockResolvedValue(err(cliError.network("E", "x")))],
    ["the inspection", () => inspector.inspect.mockResolvedValue(err(cliError.internal("E", "x")))],
    ["recovery", () => store.recover.mockResolvedValue(err(cliError.internal("E", "x")))],
  ])("cleans up when %s fails", async (_step, arrange) => {
    arrange();
    const result = await prepareInstall(deps(), { spec: NAME });
    expect(result._unsafeUnwrapErr().code).toBe("E");
    expect(release).toHaveBeenCalledOnce();
  });

  test("an empty staging is NPM_FAILED and a throw is unexpected; both discard", async () => {
    expect((await prepareInstall(deps({}), { spec: NAME }))._unsafeUnwrapErr().code).toBe(
      "NPM_FAILED",
    );
    inspector.inspect.mockRejectedValue(new Error("x"));
    expect((await prepareInstall(deps(), { spec: NAME }))._unsafeUnwrapErr().code).toBe(
      "UNEXPECTED_FAILURE",
    );
    expect(store.discard).toHaveBeenCalledTimes(2);
  });

  test("a busy lock fails before anything is staged", async () => {
    store.lock.mockResolvedValue(err(cliError.conflict("BUSY", "x")));
    expect((await prepareInstall(deps(), { spec: NAME })).isErr()).toBe(true);
    expect(store.stage).not.toHaveBeenCalled();
  });
});
