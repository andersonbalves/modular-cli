import { beforeEach, describe, expect, test, vi } from "vitest";
import { homePathsOf } from "../../../domain/home/cli-home-layout.js";
import { createFsCliHome } from "./fs-cli-home.js";

const fs = vi.hoisted(() => ({
  access: vi.fn(),
  constants: { W_OK: 2 },
  mkdir: vi.fn(),
  readFile: vi.fn(),
  stat: vi.fn(),
}));
const atomic = vi.hoisted(() => ({ removeStaleTemps: vi.fn(), writeFileAtomic: vi.fn() }));
vi.mock("node:fs/promises", () => fs);
vi.mock("./atomic-write.js", () => atomic);

const paths = homePathsOf("/h");
const home = createFsCliHome(paths, { now: () => 5 });
const failure = (code: string) => Object.assign(new Error(code), { code });

beforeEach(() => {
  vi.clearAllMocks();
  atomic.writeFileAtomic.mockResolvedValue(undefined);
});

describe("REQ-HOME CLI home adapter", () => {
  test("ensures the directories and cleans stale temporaries", async () => {
    expect((await home.ensure())._unsafeUnwrap()).toEqual([]);
    expect(fs.mkdir).toHaveBeenCalledWith(paths.stateDir, { recursive: true });
    expect(atomic.removeStaleTemps).toHaveBeenCalledWith(paths.root, 5);
    fs.access.mockRejectedValueOnce(failure("EACCES"));
    expect((await home.ensure())._unsafeUnwrapErr().code).toBe("CLI_HOME_UNAVAILABLE");
  });

  test("an absent file reads as undefined, another failure is unreadable", async () => {
    fs.readFile.mockRejectedValueOnce(failure("ENOENT"));
    expect((await home.readText("/f"))._unsafeUnwrap()).toBeUndefined();
    fs.readFile.mockRejectedValueOnce(failure("EACCES"));
    expect((await home.readText("/f"))._unsafeUnwrapErr().code).toBe("FILE_UNREADABLE");
  });

  test("reports the file mode the same way", async () => {
    fs.stat.mockResolvedValueOnce({ mode: 0o600 });
    expect((await home.fileMode("/f"))._unsafeUnwrap()).toBe(0o600);
    fs.stat.mockRejectedValueOnce(failure("ENOTDIR"));
    expect((await home.fileMode("/f"))._unsafeUnwrap()).toBeUndefined();
    fs.stat.mockRejectedValueOnce(failure("EPERM"));
    expect((await home.fileMode("/f")).isErr()).toBe(true);
  });

  test("delegates atomic writes", async () => {
    await home.writeAtomic("/f", "x", { mode: 1 });
    expect(atomic.writeFileAtomic).toHaveBeenCalledWith("/f", "x", { mode: 1 });
    atomic.writeFileAtomic.mockRejectedValueOnce(new Error("x"));
    expect((await home.writeAtomic("/f", "x")).isErr()).toBe(true);
  });
});
