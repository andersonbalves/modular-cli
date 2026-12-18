import { resolve } from "node:path";

/**
 * Directories named by `MODULAR_CLI_DEV_ADDONS` (comma-separated), as absolute paths. Same rule as
 * the engine's `parseDevDirectories` (REQ-DISC-08); the supervisor runs before the boot and must
 * not load the engine, so it keeps its own copy of this small pure function.
 */
export const parseDevAddonDirectories = (
  value: string | undefined,
  cwd: string,
): readonly string[] => [
  ...new Set(
    (value ?? "")
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part !== "")
      .map((part) => resolve(cwd, part)),
  ),
];
