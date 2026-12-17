import { cliError, err, errAsync, ok, okAsync } from "@modular-cli/sdk";
import type { InstalledAddonView, PreparedOperation } from "@modular-cli/module-api";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { AddonLifecycleDeps, PreparedAddonTransaction } from "../prepare/prepare.flow.js";
import type { AbortPrepared, HandleOwnership } from "../../prepared-handles.js";
import { installAddon, prepareInstallOperation, type InstallFlowDeps } from "./install.flow.js";

// The existing prepare step is replaced here; its own behaviour is covered by prepare-commit.flow.test.ts.
const prepare = vi.hoisted(() => ({ prepareInstall: vi.fn() }));
vi.mock("../prepare/prepare.flow.js", () => prepare);

const lifecycle = { cliVersion: "0.1.0" } as unknown as AddonLifecycleDeps;
const transaction = { operation: "install", items: [] } as unknown as PreparedAddonTransaction;
const abort: AbortPrepared = async () => [];
const handle: PreparedOperation = { id: "prep-1", operation: "install", previews: [] };
const view = { packageName: "@community/demo" } as InstalledAddonView;

const depsWith = (overrides: Partial<InstallFlowDeps> = {}) => {
  const registered: HandleOwnership[] = [];
  const deps: InstallFlowDeps = {
    lifecycleDeps: vi.fn(async () => lifecycle),
    loadAbort: async () => abort,
    register: (ownership) => {
      registered.push(ownership);
      return handle;
    },
    commit: vi.fn(() => okAsync([view])),
    ...overrides,
  };
  return { deps, registered };
};

beforeEach(() => {
  prepare.prepareInstall.mockReset();
  prepare.prepareInstall.mockResolvedValue(ok(transaction));
});

describe("REQ-INST-02 install flow: prepare", () => {
  test("resolves the providers once and registers the transaction with them", async () => {
    const signal = new AbortController().signal;
    const { deps, registered } = depsWith({ signal });

    const result = await prepareInstallOperation(deps, { spec: "@community/demo", registry: "r" });

    expect(result._unsafeUnwrap()).toBe(handle);
    expect(deps.lifecycleDeps).toHaveBeenCalledTimes(1);
    expect(prepare.prepareInstall).toHaveBeenCalledWith(lifecycle, {
      spec: "@community/demo",
      registry: "r",
      signal,
    });
    expect(registered).toEqual([{ transaction, deps: lifecycle, abort }]);
  });

  test("a rejected prepare propagates its error unchanged and registers nothing", async () => {
    const busy = cliError.conflict("OPERATION_IN_PROGRESS", "Operação em andamento.");
    prepare.prepareInstall.mockResolvedValue(err(busy));
    const { deps, registered } = depsWith();

    const result = await prepareInstallOperation(deps, { spec: "@community/demo" });

    expect(result._unsafeUnwrapErr()).toBe(busy);
    expect(registered).toEqual([]);
  });

  test("a provider that fails to resolve is an UNEXPECTED_FAILURE and registers nothing", async () => {
    const { deps, registered } = depsWith({
      lifecycleDeps: () => Promise.reject(new Error("npm indisponível")),
    });

    const error = (await prepareInstallOperation(deps, { spec: "x" }))._unsafeUnwrapErr();

    expect(`${error.category}/${error.code}`).toBe("INTERNAL/UNEXPECTED_FAILURE");
    expect(error.cause).toEqual(new Error("npm indisponível"));
    expect(registered).toEqual([]);
    expect(prepare.prepareInstall).not.toHaveBeenCalled();
  });
});

describe("REQ-INST-07 install flow: single call", () => {
  test("commits the prepared handle with the consent carried by the request", async () => {
    const { deps } = depsWith();

    const result = await installAddon(deps, {
      spec: "@community/demo",
      trust: true,
      grantEnv: ["TOKEN"],
    });

    expect(result._unsafeUnwrap()).toBe(view);
    expect(deps.commit).toHaveBeenCalledWith(handle, { trust: true, grantEnv: ["TOKEN"] });
  });

  test("a refused consent from commit is the result of the installation", async () => {
    const consent = cliError.auth("CONSENT_REQUIRED", "Consentimento necessário.");
    const { deps } = depsWith({ commit: vi.fn(() => errAsync(consent)) });

    const result = await installAddon(deps, { spec: "@community/demo" });

    expect(result._unsafeUnwrapErr()).toBe(consent);
    expect(deps.commit).toHaveBeenCalledWith(handle, {});
  });
});
