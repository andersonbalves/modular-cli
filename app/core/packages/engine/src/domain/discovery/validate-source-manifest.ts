import {
  isReservedRoot,
  validateManifest,
  type AddonManifest,
  type CliError,
  type Result,
} from "@modular-cli/sdk";

/**
 * Validates a manifest with `@modular-cli/sdk`. For privileged host modules (`isModule === true`),
 * commands under reserved host roots (`addon`, `config`, etc.) are permitted while every other
 * SDK manifest invariant (id, apiVersion, command shapes, duplicates, permissions) still applies.
 */
export const validateSourceManifest = (
  raw: unknown,
  isModule: boolean,
): Result<AddonManifest, CliError> => {
  if (!isModule) return validateManifest(raw);
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return validateManifest(raw);
  }
  const record = raw as Record<string, unknown>;
  const rawCommands = record["commands"];
  if (!Array.isArray(rawCommands)) return validateManifest(raw);

  const originalPaths: (readonly unknown[] | undefined)[] = [];
  const normalizedCommands = rawCommands.map((cmd, idx) => {
    if (typeof cmd !== "object" || cmd === null || Array.isArray(cmd)) {
      originalPaths[idx] = undefined;
      return cmd;
    }
    const cmdRec = cmd as Record<string, unknown>;
    const path = cmdRec["path"];
    if (Array.isArray(path) && typeof path[0] === "string" && isReservedRoot(path[0])) {
      originalPaths[idx] = path;
      const safeOwner = typeof record["id"] === "string" ? record["id"] : "module";
      return { ...cmdRec, path: [safeOwner, ...path] };
    }
    originalPaths[idx] = undefined;
    return cmd;
  });

  return validateManifest({ ...record, commands: normalizedCommands }).map((manifest) => ({
    ...manifest,
    commands: manifest.commands.map((cmd, idx) => {
      const orig = originalPaths[idx];
      return orig !== undefined ? { ...cmd, path: orig as readonly string[] } : cmd;
    }),
  }));
};
