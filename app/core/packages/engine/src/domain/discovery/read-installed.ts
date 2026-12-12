import { join } from "node:path";
import type { InstalledPackage } from "./reconcile-installed.js";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The installed packages of a generation: the dependencies of its `package.json` that the lockfile
 * confirms (REQ-DISC-07). Pure and total; anything unusable is simply not installed.
 */
export const installedPackagesOf = (
  packageJson: unknown,
  lockfile: unknown,
  nodeModulesDir: string,
): readonly InstalledPackage[] => {
  if (!isRecord(packageJson) || !isRecord(lockfile)) return [];
  const dependencies = packageJson["dependencies"];
  const locked = lockfile["packages"];
  if (!isRecord(dependencies) || !isRecord(locked)) return [];
  return Object.keys(dependencies).flatMap((packageName) => {
    const entry = locked[`node_modules/${packageName}`];
    if (!isRecord(entry) || typeof entry["version"] !== "string") return [];
    return [
      {
        packageName,
        version: entry["version"],
        ...(typeof entry["integrity"] === "string" ? { integrity: entry["integrity"] } : {}),
        ...(typeof entry["resolved"] === "string" ? { resolved: entry["resolved"] } : {}),
        directory: join(nodeModulesDir, packageName),
      },
    ];
  });
};

/** The generation named by the `addons/current` pointer file, or `undefined` if absent or malformed. */
export const generationOfPointer = (text: string | undefined): string | undefined => {
  const value = text?.trim();
  return value !== undefined && /^[0-9]+$/.test(value) ? value : undefined;
};

/** Relative path of the module to import for a package, following `exports`, `module` and `main`. */
export const entryOfPackage = (packageJson: unknown): string => {
  if (!isRecord(packageJson)) return "index.js";
  const exported = packageJson["exports"];
  const pick = (target: unknown): string | undefined => {
    if (typeof target === "string") return target;
    if (!isRecord(target)) return undefined;
    for (const condition of ["import", "node", "default"]) {
      const found = pick(target[condition]);
      if (found !== undefined) return found;
    }
    return undefined;
  };
  const root = isRecord(exported) && "." in exported ? exported["."] : exported;
  const fromExports = pick(root);
  if (fromExports !== undefined) return fromExports;
  for (const key of ["module", "main"]) {
    const value = packageJson[key];
    if (typeof value === "string") return value;
  }
  return "index.js";
};
