import { describe, expect, test, vi } from "vitest";
import { abortPrepared } from "./abort-prepared.js";
import type { PreparedAddonTransaction } from "./flows/prepare/prepare.flow.js";

const prepared = (discard: () => Promise<void>, release: () => Promise<void>) =>
  ({
    staged: { tempDir: "/g/2.tmp" },
    store: { discard },
    lock: { release },
  }) as unknown as PreparedAddonTransaction;

describe("REQ-MOD-06 abort of a prepared operation", () => {
  test("discards the staging and releases the lock", async () => {
    const discard = vi.fn(async () => undefined);
    const release = vi.fn(async () => undefined);
    expect(await abortPrepared(prepared(discard, release))).toEqual([]);
    expect(discard).toHaveBeenCalledWith("/g/2.tmp");
    expect(release).toHaveBeenCalledOnce();
  });

  test("reports each failing step and still tries the other", async () => {
    const fail = async () => {
      throw new Error("x");
    };
    expect(await abortPrepared(prepared(fail, fail))).toEqual(["staging", "lock"]);
  });
});
