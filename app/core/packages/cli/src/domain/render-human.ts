import type { CliError, HeadlessOutput } from "@modular-cli/sdk";
import { DEFAULT_RENDER_WIDTH, renderBlocks, type Paint } from "@modular-cli/ui-core";

/** How blocks are written: the terminal width and the paint that turns tokens into ANSI (REQ-PRES-04). */
export interface Presentation {
  readonly width: number;
  readonly paint: Paint;
}

/** No color, default width: pipes, `NO_COLOR` and tests. */
export const PLAIN_PRESENTATION: Presentation = {
  width: DEFAULT_RENDER_WIDTH,
  paint: (segment) => segment.text,
};

/**
 * Pure: the stdout text of a successful headless result: its blocks, or `data` as indented JSON when
 * it has none (REQ-PRES-02, REQ-CMD-06). Every string is sanitized by the renderer (REQ-PRES-05).
 */
export const renderSuccess = (output: HeadlessOutput, presentation: Presentation): string => {
  if (output.blocks === undefined) return `${JSON.stringify(output.data, null, 2)}\n`;
  if (output.blocks.length === 0) return "";
  return `${renderBlocks(output.blocks, presentation)}\n`;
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
