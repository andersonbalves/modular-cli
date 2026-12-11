export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

export type TableCell = string | number | boolean | null;

/** Human-output presentation of a headless result: the engine renders it as a table when not in `--json`. */
export interface TablePresentation {
  readonly columns: readonly { readonly key: string; readonly header: string }[];
  readonly rows: readonly Readonly<Record<string, TableCell>>[];
}

/** What a successful headless handler returns (REQ-ADDON-05). */
export interface HeadlessOutput {
  readonly data: JsonValue;
  /** PT-BR text for human output. */
  readonly message?: string;
  readonly table?: TablePresentation;
}
