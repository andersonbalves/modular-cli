import { describe, expect, test } from "vitest";
import { fakeHome, fakePaths } from "../../../test/support/fake-home.js";
import { invalidateCacheEntry } from "./invalidate-cache.js";

const entry = { key: { version: "1.0.0" }, status: "invalid", error: "X" };
const cache = JSON.stringify({
  schemaVersion: 1,
  cliVersion: "1",
  entries: { a: entry, b: entry },
});

describe("REQ-DISC-06 cache invalidation", () => {
  test("removes only the package's entry", async () => {
    const { home, files } = fakeHome({ [fakePaths.manifestCache]: cache });
    await invalidateCacheEntry(home, "a");
    expect(Object.keys(JSON.parse(files.get(fakePaths.manifestCache)!).entries)).toEqual(["b"]);
  });

  test.each([
    ["an unknown package", cache, "c", false],
    ["a corrupt cache", "{", "a", false],
    ["an unreadable file", cache, "a", true],
  ])("leaves the file alone for %s", async (_name, content, name, failReads) => {
    const { home, files } = fakeHome({ [fakePaths.manifestCache]: content }, { failReads });
    await invalidateCacheEntry(home, name);
    expect(files.get(fakePaths.manifestCache)).toBe(content);
  });
});
