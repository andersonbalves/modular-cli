import { describe, expect, test, vi } from "vitest";
import { windowsPathCommand } from "../../../domain/self/profile-block.js";
import { removeWindowsUserPath } from "./windows-path.js";

const child = vi.hoisted(() => ({
  execFile: vi.fn((_file: string, _args: string[], _options: object, done: () => void) => done()),
}));
vi.mock("node:child_process", () => child);

describe("REQ-INSTL-05 Windows user PATH", () => {
  test("runs the same command shown as the manual instruction", async () => {
    await removeWindowsUserPath("C:\\bin");
    expect(child.execFile.mock.calls[0]?.slice(0, 3)).toEqual([
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", windowsPathCommand("C:\\bin", "remove")],
      { windowsHide: true },
    ]);
  });
});
