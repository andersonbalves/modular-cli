import { isValidExecutableName } from "@modular-cli/sdk";

export type SpawnAuthorization =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: "not_granted" | "path_mismatch" };

const baseName = (path: string): string => path.split(/[\\/]/u).at(-1) ?? "";

/** `devin.exe` is `devin`: Windows adds an extension the manifest does not name. */
const withoutExtension = (name: string): string => name.replace(/\.(?:exe|cmd|bat|com)$/iu, "");

/**
 * Whether an addon granted `granted` may start `executable` (REQ-PORT-11): the name is in the list, and an
 * explicit `path` points at a file with that same name, so a granted name cannot start another program.
 */
export const authorizeSpawn = (
  granted: readonly string[],
  executable: string,
  path?: string,
): SpawnAuthorization => {
  if (!isValidExecutableName(executable) || !granted.includes(executable)) {
    return { ok: false, reason: "not_granted" };
  }
  if (path !== undefined && withoutExtension(baseName(path)) !== executable) {
    return { ok: false, reason: "path_mismatch" };
  }
  return { ok: true };
};
