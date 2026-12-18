// Public entry of @modular-cli/ui-core: the pure visual identity (ADR 0016). No I/O, no UI framework.
export {
  THEME_NAMES,
  DEFAULT_THEME,
  PALETTES,
  type Palette,
  type ThemeName,
} from "./domain/theme/palettes.js";
export { THEME_TOKENS, type ThemeToken, type TokenStyle } from "./domain/theme/tokens.js";
export {
  colorEnabledFor,
  isThemeName,
  resolveThemeName,
  resolveToken,
} from "./domain/theme/resolve-tokens.js";
export {
  RESERVED_KEYS,
  isReservedKey,
  type ReservedAction,
  type ReservedKey,
} from "./domain/keymap/reserved-keys.js";
export {
  DEFAULT_COLUMN_GAP,
  columnWidths,
  padEnd,
  truncate,
} from "./domain/layout/column-widths.js";
export { viewportWindow, type Viewport } from "./domain/layout/viewport-window.js";
export {
  tableLines,
  type TableCellValue,
  type TableColumn,
  type TableLines,
} from "./domain/layout/table-lines.js";
export { treeLines, type TreeLine, type TreeNode } from "./domain/layout/tree-lines.js";
export { sanitize } from "./domain/text/sanitize.js";
export {
  SPINNER_FRAMES,
  SPINNER_INTERVAL_MS,
  STATUS_KINDS,
  STATUS_LEVELS,
  statusLine,
  type StatusKind,
  type StatusLevel,
} from "./domain/status/status-kinds.js";
export {
  isDeterminate,
  percentOf,
  progressLine,
  type ProgressLineState,
} from "./domain/progress/progress-line.js";
export {
  initialProgress,
  reduceProgress,
  type ProgressEvent,
  type ProgressState,
  type ProgressStatus,
} from "./domain/progress/progress-reducer.js";
export { hardWrap, wrapText } from "./domain/text/wrap-text.js";
export {
  DEFAULT_RENDER_WIDTH,
  renderBlockLines,
  renderBlocks,
  styledLineLength,
} from "./domain/render/render-blocks.js";
export type { Paint, RenderBlock, Segment, StyledLine } from "./domain/render/render-types.js";
export {
  TASK_STATUSES,
  TASK_STATUS_KINDS,
  taskLine,
  taskSymbol,
  type TaskStatus,
  type TaskStatusKind,
} from "./domain/status/task-status.js";
