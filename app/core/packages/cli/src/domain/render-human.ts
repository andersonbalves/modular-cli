import type { CliError, HeadlessOutput, TablePresentation } from "@modular-cli/sdk";

const cellText = (value: string | number | boolean | null | undefined): string =>
  value === null || value === undefined ? "" : String(value);

/** Plain-text table: header, rule, rows, columns padded to their widest cell. */
export const renderTable = (table: TablePresentation): string => {
  const widths = table.columns.map((column) =>
    Math.max(column.header.length, ...table.rows.map((row) => cellText(row[column.key]).length)),
  );
  const line = (cells: readonly string[]): string =>
    cells
      .map((cell, index) => cell.padEnd(widths[index] ?? 0))
      .join("  ")
      .trimEnd();
  return [
    line(table.columns.map((column) => column.header)),
    line(widths.map((width) => "-".repeat(width))),
    ...table.rows.map((row) => line(table.columns.map((column) => cellText(row[column.key])))),
  ].join("\n");
};

/** Pure: the stdout text of a successful headless result (REQ-CMD-06). */
export const renderSuccess = (output: HeadlessOutput): string => {
  const parts: string[] = [];
  if (output.message !== undefined) parts.push(output.message);
  if (output.table !== undefined) parts.push(renderTable(output.table));
  if (parts.length === 0) parts.push(JSON.stringify(output.data, null, 2));
  return `${parts.join("\n\n")}\n`;
};

/** Pure: the stderr text of a failure: `✖ [CATEGORY] message` plus the hint (REQ-CMD-06). */
export const renderFailure = (error: CliError): string => {
  const lines = [`✖ [${error.category}] ${error.message}`];
  if (error.hint !== undefined) lines.push(`  Dica: ${error.hint}`);
  return `${lines.join("\n")}\n`;
};

export const renderWarning = (warning: {
  readonly code: string;
  readonly message: string;
}): string => `⚠ [${warning.code}] ${warning.message}\n`;
