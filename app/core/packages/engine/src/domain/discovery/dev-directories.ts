import { resolve } from "node:path";

/** Directories named by `MODULAR_CLI_DEV_ADDONS` (comma-separated), as absolute paths (REQ-DISC-08). */
export const parseDevDirectories = (value: string | undefined, cwd: string): readonly string[] => [
  ...new Set(
    (value ?? "")
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part !== "")
      .map((part) => resolve(cwd, part)),
  ),
];
