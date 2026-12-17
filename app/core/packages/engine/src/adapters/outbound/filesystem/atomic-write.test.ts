import { beforeEach, describe, expect, test, vi } from "vitest";
import { removeStaleTemps, tempNameFor, writeFileAtomic } from "./atomic-write.js";

const fs = vi.hoisted(() => ({
  mkdir: vi.fn(),
  open: vi.fn(),
  readdir: vi.fn(),
  rename: vi.fn(),
  rm: vi.fn(),
  stat: vi.fn(),
}));
vi.mock("node:fs/promises", () => fs);

const handle = { writeFile: vi.fn(), sync: vi.fn(), close: vi.fn() };

beforeEach(() => {
  vi.clearAllMocks();
  fs.open.mockResolvedValue(handle);
});

describe("REQ-HOME-06 atomic write", () => {
  test("syncs a temporary sibling and renames it over the target", async () => {
    await writeFileAtomic("/d/f", "x", { mode: 0o600 });
    const temp = fs.open.mock.calls[0]?.[0] as string;
    expect(temp.startsWith(tempNameFor("/d/f", process.pid, ""))).toBe(true);
    expect(fs.open).toHaveBeenCalledWith(temp, "wx", 0o600);
    expect(handle.sync).toHaveBeenCalledBefore(fs.rename);
    expect(fs.rename).toHaveBeenCalledWith(temp, "/d/f");
  });

  test("removes the temporary file when writing fails", async () => {
    fs.rename.mockRejectedValueOnce(new Error("disk"));
    await expect(writeFileAtomic("/d/f", "x")).rejects.toThrow("disk");
    expect(fs.rm).toHaveBeenCalledWith(expect.stringContaining(".tmp-"), { force: true });
    expect(handle.close).toHaveBeenCalled();
  });

  test("removes only temporary files that are old or ownerless", async () => {
    const mine = `a.tmp-${process.pid}-ab`;
    fs.readdir.mockResolvedValue([mine, `b.tmp-${process.pid}-cd`, "c.tmp-999999999-ef", "keep"]);
    fs.stat.mockImplementation(async (path: string) => ({
      mtimeMs: path.endsWith("-cd") ? 0 : 1_000_000,
    }));
    expect(await removeStaleTemps("/d", 1_000_000)).toEqual([
      `b.tmp-${process.pid}-cd`,
      "c.tmp-999999999-ef",
    ]);
  });

  test("an unreadable directory has nothing to remove", async () => {
    fs.readdir.mockRejectedValue(new Error("x"));
    expect(await removeStaleTemps("/d", 0)).toEqual([]);
  });
});
