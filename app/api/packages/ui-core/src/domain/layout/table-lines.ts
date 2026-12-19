import { columnWidths, DEFAULT_COLUMN_GAP, padEnd, truncate } from "./column-widths.js";

export type TableCellValue = string | number | boolean | null | undefined;

export interface TableColumn {
  /** Field of each row shown in this column. */
  readonly key: string;
  /** Column title. */
  readonly header: string;
  /** Wanted width; defaults to the widest cell. */
  readonly width?: number;
}

export interface TableLines {
  readonly header: string;
  readonly rule: string;
  readonly rows: readonly string[];
}

const textOf = (value: TableCellValue): string =>
  value === null || value === undefined ? "" : String(value);

const widest = (
  column: TableColumn,
  rows: readonly Readonly<Record<string, TableCellValue>>[],
): number =>
  Math.max(
    [...truncate(column.header, Number.MAX_SAFE_INTEGER)].length,
    ...rows.map((row) => [...truncate(textOf(row[column.key]), Number.MAX_SAFE_INTEGER)].length),
  );

/** The table as plain lines, each at most `width` characters (REQ-TUI-05). Pure and deterministic. */
export const tableLines = (
  columns: readonly TableColumn[],
  rows: readonly Readonly<Record<string, TableCellValue>>[],
  width: number,
  gap: number = DEFAULT_COLUMN_GAP,
): TableLines => {
  const widths = columnWidths(
    columns.map((column) => column.width ?? widest(column, rows)),
    width,
    gap,
  );
  const separator = " ".repeat(gap);
  const line = (cells: readonly string[]): string =>
    cells
      .map((cell, index) => padEnd(truncate(cell, widths[index] ?? 0), widths[index] ?? 0))
      .join(separator)
      .trimEnd();
  return {
    header: line(columns.map((column) => column.header)),
    rule: widths
      .map((columnWidth) => "─".repeat(columnWidth))
      .join(" ".repeat(gap))
      .trimEnd(),
    rows: rows.map((row) => line(columns.map((column) => textOf(row[column.key])))),
  };
};
