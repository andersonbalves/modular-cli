import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { directoryPrefix, mustUseHostCopy } from "../../domain/discovery/shared-packages.js";

export interface SharedInstanceOptions {
  /** URL of a file inside the host (the `cli` package): shared specifiers resolve as if imported from it. */
  readonly hostParentUrl: string;
  /** Directories whose code must use the host's copies: the addon home and development directories. */
  readonly guardedRoots: readonly string[];
}

/**
 * Redirects imports of the shared packages made by addon code to the host's copies, so there is one
 * `react`, one `ink`, one `sdk` and one `tui-components` per process (design D6). Synchronous
 * in-thread hooks (`module.registerHooks`), installed once before any addon import.
 */
export const installSharedInstanceHooks = (
  options: SharedInstanceOptions,
): { deregister: () => void } => {
  const guarded = options.guardedRoots.map((root) => directoryPrefix(pathToFileURL(root).href));
  const hooks = registerHooks({
    resolve: (specifier, context, nextResolve) =>
      mustUseHostCopy(specifier, context.parentURL, guarded)
        ? nextResolve(specifier, { ...context, parentURL: options.hostParentUrl })
        : nextResolve(specifier, context),
  });
  return { deregister: () => hooks.deregister() };
};
