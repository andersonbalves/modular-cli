import { describe, expect, test, vi } from "vitest";
import { createPreparedHandleRegistry, type HandleOwnership } from "./prepared-handles.js";

const item = {
  packageName: "p",
  version: "1.0.0",
  trustTier: "community",
  origin: "registry",
  resolvedHost: "h",
  declared: {},
  effective: { auth: false, env: [] },
  ceiling: { auth: false, env: [], spawn: [] },
  existingGrant: [],
  requiresConsent: true,
  selector: "*",
};
const abort = vi.fn(async () => []);
const ownership = {
  transaction: { operation: "install", items: [item] },
  deps: {},
  abort,
} as unknown as HandleOwnership;

describe("REQ-MOD-05 prepared handle registry", () => {
  test("numbers handles and previews only consent data", () => {
    const registry = createPreparedHandleRegistry();
    const first = registry.register("a", ownership);
    expect(first.id).toBe("prep-1");
    expect(registry.register("a", ownership).id).toBe("prep-2");
    expect(first.previews).toEqual([
      expect.objectContaining({ packageName: "p", resolvedHost: "h", requiresConsent: true }),
    ]);
    expect(first.previews[0]).not.toHaveProperty("selector");
  });

  test("a handle is claimed once and only by its owner", () => {
    const registry = createPreparedHandleRegistry();
    const { id } = registry.register("a", ownership);
    expect(registry.claim(id, "other", "commit").isErr()).toBe(true);
    expect(registry.claim(id, "a", "commit")._unsafeUnwrap()).toBe(registry.get(id));
    expect(registry.claim(id, "a", "commit").isErr()).toBe(true);
    expect(registry.claim("nope", "a", "commit").isErr()).toBe(true);
  });

  test("cleanup of an owner runs once per open handle and never rejects", async () => {
    abort.mockClear();
    const registry = createPreparedHandleRegistry();
    const { id } = registry.register("a", ownership);
    registry.register("b", ownership);
    await registry.cleanupOwner("a");
    await registry.cleanupOwner("a");
    await registry.cleanupOnce(registry.get(id)!);
    expect(abort).toHaveBeenCalledOnce();
  });
});
