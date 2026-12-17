import { resolve } from "node:path";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { writeScaffoldProject } from "./scaffold-writer.js";

const fs = vi.hoisted(() => ({
  mkdir: vi.fn(),
  readdir: vi.fn(),
  stat: vi.fn(),
  writeFile: vi.fn(),
}));
vi.mock("node:fs/promises", () => fs);

const files = [{ path: "src/a.ts", content: "a" }];
const failure = (code: string) => Object.assign(new Error(code), { code });
const directory = { isDirectory: () => true };

beforeEach(() => {
  vi.clearAllMocks();
  fs.stat.mockRejectedValue(failure("ENOENT"));
});

describe("REQ-SCAF-03 scaffold writer", () => {
  test("writes every file under a new directory", async () => {
    expect((await writeScaffoldProject("/p", files)).isOk()).toBe(true);
    expect(fs.writeFile).toHaveBeenCalledWith(resolve("/p", "src/a.ts"), "a", "utf8");
  });

  test.each([
    ["a file", () => fs.stat.mockResolvedValue({ isDirectory: () => false })],
    [
      "a non-empty directory",
      () => {
        fs.stat.mockResolvedValue(directory);
        fs.readdir.mockResolvedValue(["x"]);
      },
    ],
  ])("refuses %s", async (_name, arrange) => {
    arrange();
    const result = await writeScaffoldProject("/p", files);
    expect(result._unsafeUnwrapErr().code).toBe("TARGET_NOT_EMPTY");
    expect(fs.writeFile).not.toHaveBeenCalled();
  });

  test("refuses paths that leave the target, and reports other stat failures", async () => {
    const escaping = await writeScaffoldProject("/p", [...files, { path: "../x", content: "" }]);
    expect(escaping._unsafeUnwrapErr().code).toBe("INVALID_SCAFFOLD_PATH");
    expect(fs.writeFile).not.toHaveBeenCalled();
    fs.stat.mockRejectedValue(failure("EACCES"));
    const denied = await writeScaffoldProject("/p", files);
    expect(denied._unsafeUnwrapErr().code).toBe("CLI_HOME_UNAVAILABLE");
  });
});
