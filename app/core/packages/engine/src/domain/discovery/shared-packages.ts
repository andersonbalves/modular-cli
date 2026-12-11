/** Packages that must exist once per process: addons share the host's copy (REQ-DISC-09). */
export const SHARED_PACKAGES: readonly string[] = [
  "@modular-cli/sdk",
  "@modular-cli/tui-components",
  "react",
  "ink",
];

/** True for a shared package or any of its subpaths (`react/jsx-runtime`, `@modular-cli/sdk/testing`). */
export const isSharedSpecifier = (
  specifier: string,
  shared: readonly string[] = SHARED_PACKAGES,
): boolean => shared.some((name) => specifier === name || specifier.startsWith(`${name}/`));

/** `file:` URL prefix of a directory, always ending in `/`. */
export const directoryPrefix = (directoryUrl: string): string =>
  directoryUrl.endsWith("/") ? directoryUrl : `${directoryUrl}/`;

/**
 * Whether an import of `specifier` made from `parentUrl` must resolve to the host's copy:
 * only for code that lives under a guarded root (the addon home or a development directory).
 */
export const mustUseHostCopy = (
  specifier: string,
  parentUrl: string | undefined,
  guardedPrefixes: readonly string[],
): boolean =>
  parentUrl !== undefined &&
  isSharedSpecifier(specifier) &&
  guardedPrefixes.some((prefix) => parentUrl.startsWith(prefix));
