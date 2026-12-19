import { structuredPatch } from "diff";

export type DiffLineKind = "context" | "added" | "removed";

export interface DiffLine {
  readonly kind: DiffLineKind;
  /** Line number in the old text; absent for added lines. */
  readonly oldNumber?: number;
  /** Line number in the new text; absent for removed lines. */
  readonly newNumber?: number;
  readonly text: string;
}

export interface DiffHunk {
  readonly oldStart: number;
  readonly oldLines: number;
  readonly newStart: number;
  readonly newLines: number;
  readonly lines: readonly DiffLine[];
}

export interface FileDiff {
  readonly path: string;
  /** The old text was absent: every line is added. */
  readonly isNew: boolean;
  readonly hunks: readonly DiffHunk[];
}

/**
 * Unified hunks from `oldText` to `newText` with `context` unchanged lines around each change
 * (REQ-TUI-14). An absent `oldText` makes a new file.
 */
export const diffHunks = (
  path: string,
  oldText: string | undefined,
  newText: string,
  context = 3,
): FileDiff => {
  const patch = structuredPatch(path, path, oldText ?? "", newText, undefined, undefined, {
    context: Math.max(0, context),
  });
  const hunks = patch.hunks.map((hunk): DiffHunk => {
    let oldNumber = hunk.oldStart;
    let newNumber = hunk.newStart;
    const lines: DiffLine[] = [];
    for (const raw of hunk.lines) {
      const mark = raw[0];
      if (mark === "\\") continue; // "\ No newline at end of file"
      const text = raw.slice(1);
      if (mark === "+") lines.push({ kind: "added", newNumber: newNumber++, text });
      else if (mark === "-") lines.push({ kind: "removed", oldNumber: oldNumber++, text });
      else lines.push({ kind: "context", oldNumber: oldNumber++, newNumber: newNumber++, text });
    }
    return {
      oldStart: hunk.oldStart,
      oldLines: hunk.oldLines,
      newStart: hunk.newStart,
      newLines: hunk.newLines,
      lines,
    };
  });
  return { path, isNew: oldText === undefined, hunks };
};
