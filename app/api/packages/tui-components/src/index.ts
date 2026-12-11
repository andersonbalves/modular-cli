// Public entry of @modular-cli/tui-components. `react` and `ink` are peers: the host's single instance renders every view.
export { THEME_NAMES, DEFAULT_THEME, type ThemeName } from "./domain/theme/palettes.js";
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
export { chordOf, resolveBindings, type KeyConflict } from "./domain/keymap/resolve-bindings.js";
export { columnWidths, truncate } from "./domain/layout/column-widths.js";
export { viewportWindow, type Viewport } from "./domain/layout/viewport-window.js";
export type { TableCellValue, TableColumn } from "./domain/layout/table-lines.js";
export type { TreeNode } from "./domain/layout/tree-lines.js";

export {
  ThemeProvider,
  useTheme,
  useTokenStyle,
  type ThemeProviderProps,
} from "./tui/providers/ThemeProvider.js";
export { TerminalProvider, useTerminalColumns } from "./tui/providers/TerminalProvider.js";
export {
  KeymapProvider,
  useKeybindings,
  type KeyHandlers,
  type KeymapProviderProps,
} from "./tui/providers/KeymapProvider.js";
export {
  useCancelableAction,
  type CancelableAction,
} from "./tui/providers/use-cancelable-action.js";

export {
  Divider,
  KeyHintBar,
  Panel,
  Row,
  Stack,
  type KeyHint,
  type PanelProps,
  type StackProps,
} from "./tui/layout/layout.js";
export {
  Badge,
  DataTable,
  Spinner,
  StatusAlert,
  Text,
  TreeView,
  type BadgeProps,
  type DataTableProps,
  type Kind,
  type StatusAlertProps,
  type TextProps,
} from "./tui/data-display/data-display.js";
export { SelectList, type SelectItem, type SelectListProps } from "./tui/inputs/SelectList.js";
export { MultiSelectList, type MultiSelectListProps } from "./tui/inputs/MultiSelectList.js";
export { TextInput, type TextInputProps } from "./tui/inputs/TextInput.js";
export {
  AddonErrorBoundary,
  type AddonErrorBoundaryProps,
} from "./tui/boundary/AddonErrorBoundary.js";
export { mountTui, type MountTuiOptions } from "./tui/runtime/mount-tui.js";
export { renderToString, type RenderToStringOptions } from "./tui/runtime/render-to-string.js";
