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
  /** Field of each row shown in this column. */
  readonly key: string;
  /** Column title. */
  readonly header: string;
  /** Wanted width; defaults to the widest cell. */
  readonly width?: number;
}

export interface TreeBlockNode {
  /** Text of the node. */
  readonly label: string;
  /** Child nodes, drawn indented under this one. */
  readonly children?: readonly TreeBlockNode[];
}

export interface KeyValueEntry {
  /** Field name, shown in the left column. */
  readonly key: string;
  /** Field value, shown in the right column. */
  readonly value: string;
}

export type Block =
  | {
      /** Block kind. */
      readonly kind: "status";
      /** Sets the symbol and color: `success`, `error`, `warning` or `info`. */
      readonly level: StatusBlockLevel;
      /** The result in one line. */
      readonly text: string;
    }
  | {
      /** Block kind. */
      readonly kind: "text";
      /** A paragraph; it wraps to the terminal width. */
      readonly text: string;
      /**
       * `primary`, `secondary` or `muted` (for next steps).
       *
       * @defaultValue `"primary"`
       */
      readonly tone?: TextTone;
    }
  | {
      /** Block kind. */
      readonly kind: "table";
      /** Columns in display order. */
      readonly columns: readonly TableBlockColumn[];
      /** One record per row, read by each column `key`. */
      readonly rows: readonly Readonly<Record<string, TableCell>>[];
    }
  | {
      /** Block kind. */
      readonly kind: "tree";
      /** Root nodes of the hierarchy. */
      readonly nodes: readonly TreeBlockNode[];
    }
  | {
      /** Block kind. */
      readonly kind: "keyValue";
      /** The fields of one record, in display order. */
      readonly entries: readonly KeyValueEntry[];
    }
  | {
      /** Block kind. */
      readonly kind: "section";
      /** Section heading. */
      readonly title: string;
      /** Blocks grouped under the heading; sections nest at most three levels. */
      readonly blocks: readonly Block[];
    }
  | {
      /** Block kind. */
      readonly kind: "list";
      /** One line per item. */
      readonly items: readonly string[];
      /**
       * Numbers the items instead of bullets.
       *
       * @defaultValue `false`
       */
      readonly ordered?: boolean;
    }
  | {
      /** Block kind. */
      readonly kind: "code";
      /** Code to show verbatim, such as a command to copy. */
      readonly text: string;
      /** Language name, for highlighting where supported. */
      readonly language?: string;
    };
