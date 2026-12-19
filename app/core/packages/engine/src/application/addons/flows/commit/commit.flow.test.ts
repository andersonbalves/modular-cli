import { cliError, err, ok } from "@modular-cli/sdk";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakeHome } from "../../../../../test/support/fake-home.js";
import { testPolicy } from "../../../../domain/policy/policy-fixtures.js";
import type { AddonLifecycleDeps, PreparedAddonTransaction } from "../prepare/prepare.flow.js";
import { commitPrepared } from "./commit.flow.js";

const release = vi.fn(async () => undefined);
const store = {
  commit: vi.fn(async (_journal: unknown) => undefined),
  collect: vi.fn(async () => undefined),
  discard: vi.fn(async () => undefined),
};
const npm = { rebuild: vi.fn() };

const policy = {
  ...testPolicy,
  catalog: [{ ...testPolicy.catalog[0]!, packageName: "p", installScripts: ["esbuild"] }],
};
const deps = {
  home: fakeHome().home,
  policy,
  cliVersion: "1.0.0",
  store,
  npm,
  now: () => "t",
  lockMetadata: () => ({}),
} as unknown as AddonLifecycleDeps;

const transaction = (trustTier: "community" | "official"): PreparedAddonTransaction =>
  ({
    operation: "install",
    staged: { generation: 2, previous: 1, tempDir: "/g/2.tmp", finalDir: "/g/2" },
    store,
    lock: { release },
    items: [
      {
        packageName: "p",
        version: "1.0.0",
        origin: "registry",
        trustTier,
        declared: {},
        ceiling: { auth: false, env: [], spawn: [] },
        existingGrant: [],
        manifest: { id: "p" },
        cacheKey: { version: "1.0.0" },
      },
    ],
  }) as unknown as PreparedAddonTransaction;

beforeEach(() => {
  vi.clearAllMocks();
  npm.rebuild.mockResolvedValue(ok(undefined));
});

describe("REQ-INST-06/07 commit of a prepared operation", () => {
  test("journals the desired state and returns the installed views", async () => {
    const views = (
      await commitPrepared(deps, transaction("community"), { trust: true })
    )._unsafeUnwrap();
    expect(views).toEqual([expect.objectContaining({ packageName: "p", installedAt: "t" })]);
    expect(store.commit.mock.calls[0]?.[0]).toMatchObject({
      kind: "staged",
      targetGeneration: 2,
      previousGeneration: 1,
      desiredState: { p: { enabled: true, origin: "registry" } },
    });
    expect(npm.rebuild).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledOnce();
  });

  test("without consent it aborts and commits nothing", async () => {
    const result = await commitPrepared(deps, transaction("community"));
    expect(result.isErr()).toBe(true);
    expect(store.discard).toHaveBeenCalledWith("/g/2.tmp");
    expect(store.commit).not.toHaveBeenCalled();
  });

  test("an official addon runs only its allowlisted scripts, keeping a failed commit", async () => {
    npm.rebuild.mockResolvedValue(err(cliError.internal("NPM_FAILED", "x")));
    const result = await commitPrepared(deps, transaction("official"));
    expect(npm.rebuild).toHaveBeenCalledWith("/g/2", ["esbuild"]);
    expect(result._unsafeUnwrapErr().code).toBe("INSTALL_SCRIPTS_FAILED");
    expect(store.commit).toHaveBeenCalledOnce();
  });

  test("a failing commit releases the lock and is unexpected", async () => {
    store.commit.mockRejectedValueOnce(new Error("disk"));
    const result = await commitPrepared(deps, transaction("official"));
    expect(result._unsafeUnwrapErr().code).toBe("UNEXPECTED_FAILURE");
    expect(release).toHaveBeenCalledOnce();
  });
});
