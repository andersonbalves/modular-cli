/** `@` mentions for Devin: local files and directories, sent as `@<absolute path>` text (REQ-DEVIN-04). */

/** A file or directory under the working directory; `path` is relative and uses `/`. */
export interface LocalEntry {
  readonly path: string;
  readonly kind: "file" | "dir";
}

/** Lists the entries under a directory (the shell's `node:fs` adapter, ADR 0023). */
export type ListEntries = (cwd: string, signal: AbortSignal) => Promise<readonly LocalEntry[]>;

export const MENTION_LIMIT = 20;

const rank = (entry: LocalEntry, query: string): number => {
  const name = entry.path.slice(entry.path.lastIndexOf("/") + 1).toLowerCase();
  if (name.startsWith(query)) return 0;
  return entry.path.toLowerCase().startsWith(query) ? 1 : 2;
};

/** Entries whose path contains the query (case ignored): names that start with it first, then shorter paths. */
export const matchMentions = (
  entries: readonly LocalEntry[],
  query: string,
): readonly { label: string; detail: string }[] => {
  const q = query.toLowerCase();
  return entries
    .filter((entry) => entry.path.toLowerCase().includes(q))
    .toSorted((a, b) => rank(a, q) - rank(b, q) || a.path.length - b.path.length)
    .slice(0, MENTION_LIMIT)
    .map((entry) => ({
      label: entry.path,
      detail: entry.kind === "dir" ? "diretório" : "arquivo",
    }));
};

/** Devin reads a mention as `@` followed by an absolute path. */
// shortcut: joins with `/`, which Devin on Windows may not read; use path.win32 when Windows is supported.
export const toDevinMention = (cwd: string, path: string): string =>
  `@${cwd.replace(/\/+$/u, "")}/${path}`;
