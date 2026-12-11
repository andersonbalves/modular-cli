/** Roots only the host may own (REQ-ADDON-07). */
export const RESERVED_ROOTS = [
  "config",
  "addon",
  "self",
  "login",
  "logout",
  "auth",
  "help",
  "version",
] as const;

/** Verbs every addon may use as the first segment, followed by its own noun. */
export const GOVERNED_GROUPS = ["install", "list", "init", "uninstall", "update"] as const;

export const isReservedRoot = (segment: string): boolean =>
  (RESERVED_ROOTS as readonly string[]).includes(segment);

export const isGovernedGroup = (segment: string): boolean =>
  (GOVERNED_GROUPS as readonly string[]).includes(segment);

export type NamespaceViolation =
  | { readonly kind: "reserved"; readonly path: string }
  | { readonly kind: "outside"; readonly path: string; readonly prefix: string };

/**
 * Namespace rule for one command path: reserved roots are rejected; otherwise the first segment must
 * be a governed group or the addon's prefix.
 */
export const checkNamespace = (
  path: readonly string[],
  prefix: string,
): NamespaceViolation | undefined => {
  const root = path[0];
  if (root === undefined) return undefined;
  const joined = path.join(" ");
  if (isReservedRoot(root)) return { kind: "reserved", path: joined };
  if (isGovernedGroup(root) || root === prefix) return undefined;
  return { kind: "outside", path: joined, prefix };
};
