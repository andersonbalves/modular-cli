import { join } from "node:path";
import { cliError, err, ok } from "@modular-cli/sdk";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakeHome, fakePaths } from "../../../../../test/support/fake-home.js";
import { testPolicy } from "../../../../domain/policy/policy-fixtures.js";
import type { AddonLifecycleDeps } from "../prepare/prepare.flow.js";
import { prepareUpdate } from "./addon-update.flow.js";

const locks = vi.hoisted(() => ({ takeResourceLocks: vi.fn() }));
const generations = vi.hoisted(() => ({
  readCurrentGeneration: vi.fn(),
  stageGeneration: vi.fn(),
  removeStagedGeneration: vi.fn(async () => undefined),
}));
const journal = vi.hoisted(() => ({ recoverPendingJournal: vi.fn() }));
vi.mock("../../../../adapters/outbound/filesystem/lock-file.js", () => locks);
vi.mock("../../../../adapters/outbound/filesystem/generations-fs.js", () => generations);
vi.mock("../../journal-recovery.js", () => journal);

const NAME = "@community/demo";
const release = vi.fn(async () => undefined);
const npm = { view: vi.fn(), install: vi.fn() };
const inspector = { inspect: vi.fn() };
const tree = (dir: string, version: string) => ({
  [join(dir, "package.json")]: JSON.stringify({ dependencies: { [NAME]: version } }),
  [join(dir, "package-lock.json")]: JSON.stringify({
    packages: { [`node_modules/${NAME}`]: { version } },
  }),
});
const files = {
  ...tree(join(fakePaths.generationsDir, "1"), "1.0.0"),
  ...tree("/g/2.tmp", "1.1.0"),
};
const deps = (over: Partial<AddonLifecycleDeps> = {}): AddonLifecycleDeps =>
  ({
    home: fakeHome(files).home,
    policy: testPolicy,
    hostSdkVersion: "0.1.0",
    store: {},
    npm,
    inspector,
    lockMetadata: () => ({}),
    ...over,
  }) as unknown as AddonLifecycleDeps;
const versions = (...list: string[]) =>
  ok(list.map((version) => ({ version, peerDependencies: { "@modular-cli/sdk": "^0.1.0" } })));

beforeEach(() => {
  vi.clearAllMocks();
  locks.takeResourceLocks.mockResolvedValue(ok({ release }));
  journal.recoverPendingJournal.mockResolvedValue(ok(undefined));
  generations.readCurrentGeneration.mockResolvedValue(1);
  generations.stageGeneration.mockResolvedValue({ generation: 2, tempDir: "/g/2.tmp" });
  npm.view.mockResolvedValue(versions("1.0.0", "1.1.0"));
  npm.install.mockResolvedValue(ok(undefined));
  inspector.inspect.mockResolvedValue(ok({ permissions: {} }));
});

describe("REQ-INST-09 prepare update", () => {
  test("stages only addons that have a newer compatible version", async () => {
    const prepared = (await prepareUpdate(deps()))._unsafeUnwrap()!;
    expect(prepared.operation).toBe("update");
    expect(npm.install).toHaveBeenCalledWith("/g/2.tmp", [`${NAME}@1.1.0`], {});
    expect(prepared.items[0]).toMatchObject({ packageName: NAME, version: "1.1.0" });
    expect(release).not.toHaveBeenCalled();
  });

  test("returns nothing, writing nothing, when already current", async () => {
    npm.view.mockResolvedValue(versions("1.0.0"));
    expect((await prepareUpdate(deps()))._unsafeUnwrap()).toBeNull();
    expect(generations.stageGeneration).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledOnce();
  });

  test("rejects an addon that is not installed, and a policy that forbids installs", async () => {
    const missing = await prepareUpdate(deps(), { packageName: "other" });
    expect(missing._unsafeUnwrapErr().code).toBe("ADDON_NOT_INSTALLED");
    const forbidden = await prepareUpdate(
      deps({ policy: { ...testPolicy, allowAddonInstall: false } }),
    );
    expect(forbidden._unsafeUnwrapErr().code).toBe("ADDON_INSTALL_DISABLED");
  });

  test.each([
    ["view", () => npm.view.mockResolvedValue(err(cliError.network("E", "x")))],
    ["install", () => npm.install.mockResolvedValue(err(cliError.network("E", "x")))],
    ["inspect", () => inspector.inspect.mockResolvedValue(err(cliError.internal("E", "x")))],
    [
      "recovery",
      () => journal.recoverPendingJournal.mockResolvedValue(err(cliError.internal("E", "x"))),
    ],
  ])("releases the lock when %s fails", async (_step, arrange) => {
    arrange();
    expect((await prepareUpdate(deps()))._unsafeUnwrapErr().code).toBe("E");
    expect(release).toHaveBeenCalledOnce();
  });

  test("a throw discards the staging", async () => {
    inspector.inspect.mockRejectedValue(new Error("x"));
    expect((await prepareUpdate(deps()))._unsafeUnwrapErr().code).toBe("UNEXPECTED_FAILURE");
    expect(generations.removeStagedGeneration).toHaveBeenCalledWith("/g/2.tmp");
  });
});
