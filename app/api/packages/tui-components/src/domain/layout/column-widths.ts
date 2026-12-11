export const DEFAULT_COLUMN_GAP = 2;

/**
 * Widths for a table in `totalWidth` columns: the wanted widths when they fit, otherwise the widest
 * columns shrink first (water-filling). The result plus the gaps never exceeds `totalWidth` (REQ-TUI-05).
 */
export const columnWidths = (
  wanted: readonly number[],
  totalWidth: number,
  gap: number = DEFAULT_COLUMN_GAP,
): number[] => {
  const count = wanted.length;
  if (count === 0) return [];
  const available = Math.max(0, Math.floor(totalWidth) - gap * (count - 1));
  const desired = wanted.map((width) => Math.max(0, Math.floor(width)));
  if (desired.reduce((sum, width) => sum + width, 0) <= available) return desired;

  // The largest cap L such that sum(min(width, L)) <= available.
  let low = 0;
  let high = Math.max(...desired);
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    const used = desired.reduce((sum, width) => sum + Math.min(width, middle), 0);
    if (used <= available) low = middle;
    else high = middle - 1;
  }
  const widths = desired.map((width) => Math.min(width, low));
  let left = available - widths.reduce((sum, width) => sum + width, 0);
  for (let index = 0; index < count && left > 0; index += 1) {
    if ((desired[index] ?? 0) > (widths[index] ?? 0)) {
      widths[index] = (widths[index] ?? 0) + 1;
      left -= 1;
    }
  }
  return widths;
};

/** A cell's text on one line, cut to `width` with an ellipsis. */
export const truncate = (text: string, width: number): string => {
  const flat = text.replace(/\s+/g, " ");
  const chars = [...flat];
  if (chars.length <= width) return flat;
  if (width <= 0) return "";
  return `${chars.slice(0, width - 1).join("")}…`;
};

export const padEnd = (text: string, width: number): string =>
  text + " ".repeat(Math.max(0, width - [...text].length));
