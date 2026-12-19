import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  directoryPrefix,
  mustUseHostCopy,
  packageRootOf,
} from "../../domain/discovery/shared-packages.js";

export interface SharedInstanceOptions {
  /** URL of a file inside the host (the `cli` package): shared specifiers resolve as if imported from it. */
  readonly hostParentUrl: string;
  /** Directories whose code must use the host's copies: the addon home and development directories. */
  readonly guardedRoots: readonly string[];
}

/** The nearest directory above a `file:` URL that holds a `package.json`, as a URL prefix. */
const nearestPackageDir = (url: string): string | undefined => {
  if (!url.startsWith("file:")) return undefined;
  for (let dir = dirname(fileURLToPath(url)); ; dir = dirname(dir)) {
    if (existsSync(join(dir, "package.json"))) return directoryPrefix(pathToFileURL(dir).href);
    if (dirname(dir) === dir) return undefined;
  }
};

/**
 * Redirects imports of the shared packages made by addon code to the host's copies, so there is one
 * `react`, one `ink`, one `sdk` and one `tui-components` per process (design D6). Synchronous
 * in-thread hooks (`module.registerHooks`), installed once before any addon import.
 */
export const installSharedInstanceHooks = (
  options: SharedInstanceOptions,
): { deregister: () => void } => {
  const guarded = options.guardedRoots.map((root) => directoryPrefix(pathToFileURL(root).href));
  const isGuarded = (url: string | undefined) =>
    url !== undefined && guarded.some((prefix) => url.startsWith(prefix));
  const hooks = registerHooks({
    resolve: (specifier, context, nextResolve) => {
      if (mustUseHostCopy(specifier, context.parentURL, guarded)) {
        return nextResolve(specifier, { ...context, parentURL: options.hostParentUrl });
      }
      const resolved = nextResolve(specifier, context);
      // A package the addon pulls in may live outside its directory (a pnpm workspace symlinks to
      // the store): guard it too, so its own `react` import is the host's copy.
      // A workspace link resolves outside `node_modules`: its package directory is the root.
      const root =
        isGuarded(context.parentURL) && !isGuarded(resolved.url)
          ? (packageRootOf(resolved.url) ?? nearestPackageDir(resolved.url))
          : undefined;
      if (root !== undefined) guarded.push(root);
      return resolved;
    },
  });
  return { deregister: () => hooks.deregister() };
};
