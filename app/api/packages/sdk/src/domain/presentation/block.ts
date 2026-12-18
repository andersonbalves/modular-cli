/** The closed vocabulary of presentation blocks a headless handler may return (REQ-PRES-01). */
export const BLOCK_KINDS = [
  "status",
  "text",
  "table",
  "tree",
  "keyValue",
  "section",
  "list",
  "code",
] as const;

export type BlockKind = (typeof BLOCK_KINDS)[number];

export const STATUS_BLOCK_LEVELS = ["success", "error", "warning", "info"] as const;
export type StatusBlockLevel = (typeof STATUS_BLOCK_LEVELS)[number];

export const TEXT_TONES = ["primary", "secondary", "muted"] as const;
export type TextTone = (typeof TEXT_TONES)[number];

/** `section` nesting SHALL NOT exceed this many levels (REQ-PRES-01). */
export const MAX_SECTION_DEPTH = 3;

export type TableCell = string | number | boolean | null;

export interface TableBlockColumn {
  readonly key: string;
  readonly header: string;
  /** Wanted width; defaults to the widest cell. */
  readonly width?: number;
}

export interface TreeBlockNode {
  readonly label: string;
  readonly children?: readonly TreeBlockNode[];
}

export interface KeyValueEntry {
  readonly key: string;
  readonly value: string;
}

export type Block =
  | { readonly kind: "status"; readonly level: StatusBlockLevel; readonly text: string }
  | { readonly kind: "text"; readonly text: string; readonly tone?: TextTone }
  | {
      readonly kind: "table";
      readonly columns: readonly TableBlockColumn[];
      readonly rows: readonly Readonly<Record<string, TableCell>>[];
    }
  | { readonly kind: "tree"; readonly nodes: readonly TreeBlockNode[] }
  | { readonly kind: "keyValue"; readonly entries: readonly KeyValueEntry[] }
  | { readonly kind: "section"; readonly title: string; readonly blocks: readonly Block[] }
  | { readonly kind: "list"; readonly items: readonly string[]; readonly ordered?: boolean }
  | { readonly kind: "code"; readonly text: string; readonly language?: string };
