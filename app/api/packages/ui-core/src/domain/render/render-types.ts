import type { StatusLevel } from "../status/status-kinds.js";
import type { ThemeToken } from "../theme/tokens.js";
import type { TableCellValue, TableColumn } from "../layout/table-lines.js";
import type { TreeNode } from "../layout/tree-lines.js";

/**
 * The block vocabulary as the renderer reads it. The SDK owns the contract (`Block`) and a type test
 * keeps the two structurally equal; this file is the renderer's own view of it.
 */
export type RenderBlock =
  | { readonly kind: "status"; readonly level: StatusLevel; readonly text: string }
  | {
      readonly kind: "text";
      readonly text: string;
      readonly tone?: "primary" | "secondary" | "muted";
    }
  | {
      readonly kind: "table";
      readonly columns: readonly TableColumn[];
      readonly rows: readonly Readonly<Record<string, TableCellValue>>[];
    }
  | { readonly kind: "tree"; readonly nodes: readonly TreeNode[] }
  | {
      readonly kind: "keyValue";
      readonly entries: readonly { readonly key: string; readonly value: string }[];
    }
  | { readonly kind: "section"; readonly title: string; readonly blocks: readonly RenderBlock[] }
  | { readonly kind: "list"; readonly items: readonly string[]; readonly ordered?: boolean }
  | { readonly kind: "code"; readonly text: string; readonly language?: string };

/** A run of text with the semantic token it takes its color from; none means the terminal default. */
export interface Segment {
  readonly text: string;
  readonly token?: ThemeToken;
  readonly bold?: boolean;
}

export type StyledLine = readonly Segment[];

/** Turns one segment into the text to write; the Host adds ANSI here, the testing kit adds nothing. */
export type Paint = (segment: Segment) => string;
