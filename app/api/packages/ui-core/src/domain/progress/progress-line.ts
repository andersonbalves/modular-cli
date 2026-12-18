import { truncate } from "../layout/column-widths.js";

/** What a progress line shows. `total` that is not a positive integer makes the bar indeterminate. */
export interface ProgressLineState {
  readonly value: number;
  readonly total?: number | undefined;
  readonly label?: string | undefined;
}

const FILLED = "█";
const EMPTY = "░";
const MAX_BAR = 30;
const MIN_BAR = 8;
const SEGMENT = 3;
/** Width of the percentage text (`100%`), and the space that separates it from the bar. */
const PERCENT_WIDTH = 4;

export const isDeterminate = (total: number | undefined): total is number =>
  total !== undefined && Number.isInteger(total) && total > 0;

const clamp = (value: number, total: number): number =>
  Number.isFinite(value) ? Math.min(Math.max(value, 0), total) : 0;

/** Whole percent, floored so that 100% means finished (REQ-TUI-08). Monotonic in `value`. */
export const percentOf = (value: number, total: number): number =>
  Math.floor((100 * clamp(value, total)) / total);

const countOf = (text: string): number => [...text].length;

/**
 * One progress line of at most `width` characters: `label bar  50%`, or `label bar` and a moving
 * segment when indeterminate (`frame` picks its position). The text alone carries the state, so it
 * reads the same without color (REQ-TUI-08, REQ-PRES-08). Pure and deterministic.
 */
export const progressLine = (state: ProgressLineState, width: number, frame = 0): string => {
  if (!(width >= 1)) return "";
  const { total } = state;
  const determinate = isDeterminate(total);
  const percent = determinate ? `${percentOf(state.value, total)}%`.padStart(PERCENT_WIDTH) : "";
  const reserved = determinate ? PERCENT_WIDTH + 1 : 0;

  const labelRoom = width - reserved - 1 - MIN_BAR;
  const label = labelRoom >= 1 && state.label ? truncate(state.label, labelRoom) : "";
  const labelPart = label === "" ? "" : `${label} `;
  const barWidth = Math.min(MAX_BAR, width - reserved - countOf(labelPart));

  if (barWidth < 1) {
    if (!determinate) return truncate(state.label ?? "", width);
    return countOf(percent) <= width ? percent : truncate(percent.trim(), width);
  }

  if (determinate) {
    const filled = Math.floor((barWidth * clamp(state.value, total)) / total);
    return `${labelPart}${FILLED.repeat(filled)}${EMPTY.repeat(barWidth - filled)} ${percent}`;
  }

  const segment = Math.min(SEGMENT, barWidth);
  const start = Number.isFinite(frame) ? Math.abs(Math.trunc(frame)) % barWidth : 0;
  const cells = Array.from({ length: barWidth }, (_, index) =>
    (index - start + barWidth) % barWidth < segment ? FILLED : EMPTY,
  );
  return `${labelPart}${cells.join("")}`;
};
