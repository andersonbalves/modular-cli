import { describe, expect, test, vi } from "vitest";
import { listSelfVersions, readSelfVersion } from "./self-version-read.js";

const fs = vi.hoisted(() => ({ readFile: vi.fn(), readdir: vi.fn() }));
vi.mock("node:fs/promises", () => fs);

const read = (content: unknown) => {
  fs.readFile.mockResolvedValueOnce(JSON.stringify(content));
  return readSelfVersion("/h", "1.0.0");
};

describe("REQ-UPD self version reading", () => {
  test("decodes a version, defaulting the channel and dropping a bad previous", async () => {
    expect(await read({ nodeVersion: "26.0.0", entry: "e", previous: "x" })).toEqual({
      nodeVersion: "26.0.0",
      entry: "e",
      channel: "latest",
    });
    expect(
      await read({ nodeVersion: "26.0.0", entry: "e", previous: "0.9.0", channel: "dev" }),
    ).toMatchObject({ previous: "0.9.0", channel: "dev" });
  });

  test("is undefined for a bad name, content or file", async () => {
    expect(await readSelfVersion("/h", "../x")).toBeUndefined();
    expect(await read({ nodeVersion: "x", entry: "e" })).toBeUndefined();
    expect(await read({ nodeVersion: "26.0.0" })).toBeUndefined();
    fs.readFile.mockRejectedValueOnce(new Error("x"));
    expect(await readSelfVersion("/h", "1.0.0")).toBeUndefined();
  });

  test("lists versions in semver order", async () => {
    fs.readdir.mockResolvedValue(["10.0.0", "current", "2.0.0"]);
    expect(await listSelfVersions("/h")).toEqual(["2.0.0", "10.0.0"]);
  });
});
