import { describe, expect, test } from "vitest";
import { validateSourceManifest } from "./validate-source-manifest.js";

const manifest = (path: string[]) => ({
  id: "addon-manager",
  name: "A",
  version: "1.0.0",
  apiVersion: 1,
  description: "d",
  commands: [{ path, summary: "s", loadHeadless: () => Promise.reject(new Error("never")) }],
});

describe("REQ-MOD source manifest validation", () => {
  test("a module may own a reserved root, keeping its path", () => {
    const result = validateSourceManifest(manifest(["addon", "list"]), true);
    expect(result._unsafeUnwrap().commands[0]?.path).toEqual(["addon", "list"]);
  });

  test("an addon may not", () => {
    expect(validateSourceManifest(manifest(["addon", "list"]), false).isErr()).toBe(true);
  });

  test("a module still obeys every other rule", () => {
    expect(validateSourceManifest({ ...manifest(["addon"]), apiVersion: 9 }, true).isErr()).toBe(
      true,
    );
    for (const raw of [null, [], { commands: 1 }, { commands: [null] }]) {
      expect(validateSourceManifest(raw, true).isErr()).toBe(true);
    }
  });
});
