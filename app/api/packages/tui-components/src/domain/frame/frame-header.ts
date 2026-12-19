const SEPARATOR = " › ";

/**
 * The text of the Host frame's header (REQ-TUI-19): the addon id and, for a subcommand, the path after
 * the command prefix, cut to one row. The first path segment is the prefix, so it is not repeated.
 */
export const frameHeader = (
  addonId: string,
  commandPath: readonly string[],
  columns: number,
): string => [addonId, ...commandPath.slice(1)].join(SEPARATOR).slice(0, Math.max(0, columns));
