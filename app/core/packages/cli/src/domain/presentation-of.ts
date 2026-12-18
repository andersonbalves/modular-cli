import { DEFAULT_THEME, DEFAULT_RENDER_WIDTH, colorEnabledFor } from "@modular-cli/ui-core";
import { createAnsiPaint } from "./ansi-paint.js";
import type { Presentation } from "./render-human.js";

/** What the Host knows about its stdout when it writes human output. */
export interface PresentationFacts {
  readonly stdoutIsTty: boolean;
  /** Raw `NO_COLOR`. */
  readonly noColor: string | undefined;
  /** `process.stdout.getColorDepth()`, when the stream is a terminal. */
  readonly colorDepth: number | undefined;
  /** `process.stdout.columns`, when known. */
  readonly columns: number | undefined;
}

const usableWidth = (columns: number | undefined): number =>
  columns !== undefined && Number.isInteger(columns) && columns > 0
    ? columns
    : DEFAULT_RENDER_WIDTH;

/** Pure: color only on a terminal that supports it and where `NO_COLOR` is unset; 80 columns when unknown (REQ-PRES-04). */
export const presentationOf = (
  facts: PresentationFacts,
  theme: string = DEFAULT_THEME,
): Presentation => ({
  width: usableWidth(facts.columns),
  paint: createAnsiPaint(
    theme,
    facts.stdoutIsTty && colorEnabledFor(facts.noColor, facts.colorDepth),
  ),
});
