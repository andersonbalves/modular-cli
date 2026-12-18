// Development-only helper of bin-dev.mjs (excluded from the published package): the roots a
// development entry hands to `runProcess` (REQ-WATCH-02, REQ-DEV-12, design D6 and D9).
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";

const readState = (repoRoot) => {
  const path = join(repoRoot, ".user", "dev-link.json");
  if (!existsSync(path)) return undefined;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return undefined;
  }
};

/** The `app/api` package directories that `task dev:link` linked: empty when no link is active. */
export const linkedPackageRoots = (repoRoot) =>
  (readState(repoRoot)?.packages ?? [])
    .filter((name) => typeof name === "string" && name.startsWith("@modular-cli/"))
    .map((name) => join(repoRoot, "app", "api", "packages", name.slice("@modular-cli/".length)))
    .filter((directory) => existsSync(directory))
    // The loader resolves symlinks, so the guard must name the real directories.
    .map((directory) => realpathSync(directory));

const distOf = (directory) => join(directory, "dist");

/**
 * Directories the supervisor watches under `--watch`: the build output of the Host packages and,
 * while linked, of the api packages. Missing ones are left out (the polling fallback would warn).
 */
export const watchRoots = (repoRoot) => {
  const core = join(repoRoot, "app", "core", "packages");
  const modules = existsSync(join(core, "modules")) ? readdirSync(join(core, "modules")) : [];
  return [
    ...["cli", "engine", "module-api"].map((name) => distOf(join(core, name))),
    ...modules.map((name) => distOf(join(core, "modules", name))),
    ...linkedPackageRoots(repoRoot).map(distOf),
  ].filter((directory) => existsSync(directory));
};
