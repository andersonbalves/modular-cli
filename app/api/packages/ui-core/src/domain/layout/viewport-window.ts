export interface Viewport {
  /** First visible index. */
  readonly start: number;
  /** One past the last visible index. */
  readonly end: number;
}

/**
 * The slice of a long list that is visible. Scrolls the least that keeps the cursor inside the window,
 * starting from the previous `start` (REQ-TUI-05).
 */
export const viewportWindow = (
  total: number,
  visible: number,
  cursor: number,
  previousStart = 0,
): Viewport => {
  const size = Math.max(0, Math.min(Math.floor(visible), total));
  if (size === 0) return { start: 0, end: 0 };
  const at = Math.min(Math.max(cursor, 0), total - 1);
  let start = Math.min(Math.max(previousStart, 0), total - size);
  if (at < start) start = at;
  else if (at >= start + size) start = at - size + 1;
  return { start, end: start + size };
};
