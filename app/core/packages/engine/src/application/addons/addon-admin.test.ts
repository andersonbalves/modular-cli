import { cliError, err, ok, okAsync } from "@modular-cli/sdk";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakeHome } from "../../../test/support/fake-home.js";
import {
  createAddonAdmin,
  createPreparedHandleManager,
  type AddonWriteRuntime,
} from "./addon-admin.js";

const flows = vi.hoisted(() => ({
  prepareInstallOperation: vi.fn(),
  installAddon: vi.fn(),
  prepareUpdate: vi.fn(),
  commitPrepared: vi.fn(),
  uninstallAddon: vi.fn(),
  rollbackAddon: vi.fn(),
  setAddonEnabled: vi.fn(),
  setAddonGrants: vi.fn(),
}));
vi.mock("./flows/install/install.flow.js", () => flows);
vi.mock("./flows/addon-update/addon-update.flow.js", () => flows);
vi.mock("./flows/uninstall/uninstall.flow.js", () => flows);
vi.mock("./flows/rollback/rollback.flow.js", () => flows);
vi.mock("./admin-writes.js", () => flows);

const runtime = {
  home: fakeHome().home,
  policy: {},
  cliVersion: "1.0.0",
  hostSdkVersion: "1.0.0",
  now: () => "t",
  lockMetadata: () => ({}),
  getStore: async () => ({}),
  getNpm: async () => ({}),
  getInspector: async () => ({}),
} as unknown as AddonWriteRuntime;

const abort = vi.fn(async () => []);
const transaction = { operation: "update", items: [] };
const loaders = {
  loadCommitFlow: async () => ({ commitPrepared: flows.commitPrepared }),
  loadAbort: async () => abort,
};
const port = () => createPreparedHandleManager(loaders).createPort("a", [], runtime);

beforeEach(() => {
  vi.clearAllMocks();
  flows.prepareUpdate.mockResolvedValue(ok(transaction));
  flows.commitPrepared.mockResolvedValue(ok([]));
});

describe("REQ-MOD-05 addon administration port", () => {
  test("a prepared update is committed once with the dependencies prepare resolved", async () => {
    const admin = port();
    const handle = (await admin.prepareUpdate("p"))._unsafeUnwrap()!;
    expect((await admin.commit(handle, { trust: true })).isOk()).toBe(true);
    expect((await admin.commit(handle, {})).isErr()).toBe(true);
    expect(flows.commitPrepared).toHaveBeenCalledOnce();
    expect(flows.commitPrepared.mock.calls[0]?.slice(1)).toEqual([transaction, { trust: true }]);
  });

  test("abort cleans up once, however often it is called", async () => {
    const admin = port();
    const handle = (await admin.prepareUpdate(undefined))._unsafeUnwrap()!;
    await admin.abort(handle);
    await admin.abort(handle);
    expect(abort).toHaveBeenCalledExactlyOnceWith(transaction);
  });

  test("update commits what was prepared, and nothing when up to date", async () => {
    await port().update("p", { trust: true, grantEnv: ["X"] });
    expect(flows.commitPrepared.mock.calls[0]?.[2]).toEqual({ trust: true, grantEnv: ["X"] });
    flows.commitPrepared.mockClear();
    flows.prepareUpdate.mockResolvedValue(ok(null));
    expect((await port().update("p"))._unsafeUnwrap()).toEqual([]);
    expect(flows.commitPrepared).not.toHaveBeenCalled();
  });

  test("prepare errors are propagated and throws are unexpected failures", async () => {
    const busy = cliError.conflict("OPERATION_IN_PROGRESS", "x");
    flows.prepareUpdate.mockResolvedValue(err(busy));
    expect((await port().prepareUpdate("p"))._unsafeUnwrapErr()).toBe(busy);
    flows.prepareUpdate.mockRejectedValue(new Error("x"));
    expect((await port().prepareUpdate("p"))._unsafeUnwrapErr().code).toBe("UNEXPECTED_FAILURE");
  });

  test("a commit that throws, or whose flow cannot load, is an unexpected failure", async () => {
    flows.commitPrepared.mockRejectedValue(new Error("x"));
    const admin = port();
    const handle = (await admin.prepareUpdate("p"))._unsafeUnwrap()!;
    expect((await admin.commit(handle, {}))._unsafeUnwrapErr().code).toBe("UNEXPECTED_FAILURE");

    abort.mockClear();
    const unloadable = createPreparedHandleManager({
      ...loaders,
      loadCommitFlow: () => Promise.reject(new Error("load")),
    }).createPort("a", [], runtime);
    const other = (await unloadable.prepareUpdate("p"))._unsafeUnwrap()!;
    expect((await unloadable.commit(other, {})).isErr()).toBe(true);
    expect(abort).toHaveBeenCalledOnce();
  });

  test("other writes are delegated to their flows", async () => {
    flows.uninstallAddon.mockResolvedValue(ok(undefined));
    flows.rollbackAddon.mockResolvedValue(ok({ generation: 1 }));
    flows.setAddonEnabled.mockResolvedValue(ok(undefined));
    flows.setAddonGrants.mockResolvedValue(ok(undefined));
    flows.installAddon.mockReturnValue(okAsync([]));
    flows.prepareInstallOperation.mockReturnValue(okAsync({ id: "prep-1" }));
    const admin = port();
    await admin.uninstall("p");
    await admin.rollback();
    await admin.setEnabled("p", false);
    await admin.setGrants("p", { env: ["X"] });
    await admin.install({ spec: "p" });
    await admin.prepareInstall({ spec: "p" });
    expect(flows.uninstallAddon.mock.calls[0]?.[1]).toBe("p");
    expect(flows.setAddonEnabled.mock.calls[0]?.slice(1)).toEqual(["p", false]);
    expect(flows.setAddonGrants.mock.calls[0]?.slice(1)).toEqual(["p", { env: ["X"] }]);
    for (const flow of [flows.rollbackAddon, flows.installAddon, flows.prepareInstallOperation]) {
      expect(flow).toHaveBeenCalledOnce();
    }
  });

  test("without a write runtime every write is unavailable", async () => {
    const admin = createAddonAdmin([]);
    expect(admin.list()._unsafeUnwrap()).toEqual([]);
    expect((await admin.rollback())._unsafeUnwrapErr().code).toBe("WRITE_RUNTIME_UNAVAILABLE");
  });
});
