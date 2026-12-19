import { Box } from "ink";
import { useMemo } from "react";
import { diffHunks, type DiffLineKind } from "../../domain/diff/diff.js";
import { Text } from "./data-display.js";
import type { ThemeToken } from "@modular-cli/ui-core";
import { useTerminalColumns } from "../providers/TerminalProvider.js";

export interface DiffViewProps {
  /** Path shown in the header. */
  readonly path: string;
  /** Text before the change; leave it out for a new file. */
  readonly oldText?: string | undefined;
  /** Text after the change. */
  readonly newText: string;
  /**
   * Unchanged lines shown around each change.
   *
   * @defaultValue `3`
   */
  readonly context?: number;
  /**
   * Most lines to draw; the rest is cut with a line saying how many are hidden.
   *
   * @defaultValue `30`
   */
  readonly maxLines?: number;
  /**
   * Width to cut lines at.
   *
   * @defaultValue the terminal width
   */
  readonly width?: number;
}

interface Row {
  readonly text: string;
  readonly tone: ThemeToken;
}

const MARK: Readonly<Record<DiffLineKind, string>> = { context: " ", added: "+", removed: "-" };
const TONE: Readonly<Record<DiffLineKind, ThemeToken>> = {
  context: "text.muted",
  added: "status.success",
  removed: "status.error",
};

const fit = (text: string, width: number): string => {
  const letters = [...text];
  return letters.length <= width ? text : `${letters.slice(0, Math.max(0, width - 1)).join("")}…`;
};

/** Unified hunks with line numbers; `+` and `-` mark changes in addition to color (REQ-TUI-14). */
export const DiffView = ({
  path,
  oldText,
  newText,
  context = 3,
  maxLines = 30,
  width,
}: DiffViewProps) => {
  const columns = useTerminalColumns();
  const limit = Math.max(1, width ?? columns);
  const rows = useMemo((): Row[] => {
    const diff = diffHunks(path, oldText, newText, context);
    const numbers = diff.hunks.flatMap((hunk) =>
      hunk.lines.flatMap((line) => [line.oldNumber ?? 0, line.newNumber ?? 0]),
    );
    const gutter = String(Math.max(1, ...numbers)).length;
    const out: Row[] = [
      { text: `${path}${diff.isNew ? " (novo arquivo)" : ""}`, tone: "text.primary" },
    ];
    if (diff.hunks.length === 0) out.push({ text: "sem alterações", tone: "text.muted" });
    for (const hunk of diff.hunks) {
      out.push({
        text: `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@`,
        tone: "status.info",
      });
      for (const line of hunk.lines) {
        const number = String(line.newNumber ?? line.oldNumber ?? "").padStart(gutter);
        out.push({ text: `${number} ${MARK[line.kind]} ${line.text}`, tone: TONE[line.kind] });
      }
    }
    return out;
  }, [path, oldText, newText, context]);

  const shown =
    rows.length <= maxLines
      ? rows
      : [
          ...rows.slice(0, Math.max(0, maxLines - 1)),
          { text: `… ${rows.length - (maxLines - 1)} linhas ocultas`, tone: "text.muted" as const },
        ];
  return (
    <Box flexDirection="column">
      {shown.map((row, index) => (
        <Text key={index} tone={row.tone} bold={index === 0}>
          {fit(row.text, limit)}
        </Text>
      ))}
    </Box>
  );
};
