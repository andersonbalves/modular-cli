import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { windowsPathCommand } from "../../../domain/self/profile-block.js";

const run = promisify(execFile);

/**
 * Removes `bin` from the Windows user `PATH` (REQ-INSTL-05). Only the user scope is written; the
 * machine `PATH` is never touched. The command is the one `windowsPathCommand` prints as a manual
 * instruction, so both paths share one definition of the change.
 */
export async function removeWindowsUserPath(bin: string): Promise<void> {
  await run(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", windowsPathCommand(bin, "remove")],
    {
      windowsHide: true,
    },
  );
}
