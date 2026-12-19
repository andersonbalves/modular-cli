// Public entry of @modular-cli/tui-components. `react` and `ink` are peers: the host's single instance renders every view.
export {
  THEME_NAMES,
  DEFAULT_THEME,
  type ThemeName,
  THEME_TOKENS,
  type ThemeToken,
  type TokenStyle,
  colorEnabledFor,
  isThemeName,
  resolveThemeName,
  resolveToken,
  RESERVED_KEYS,
  isReservedKey,
  type ReservedAction,
  type ReservedKey,
  columnWidths,
  truncate,
  viewportWindow,
  type Viewport,
  type TableCellValue,
  type TableColumn,
  type TreeNode,
} from "@modular-cli/ui-core";
export { chordOf, resolveBindings, type KeyConflict } from "./domain/keymap/resolve-bindings.js";

export {
  ThemeProvider,
  useTheme,
  useTokenStyle,
  type ThemeProviderProps,
} from "./tui/providers/ThemeProvider.js";
export {
  TerminalProvider,
  useScreen,
  useTerminalColumns,
  type ScreenInfo,
} from "./tui/providers/TerminalProvider.js";
export {
  KeymapProvider,
  useBackHandler,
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
export { ProgressBar, type ProgressBarProps } from "./tui/progress/ProgressBar.js";
export { TaskList, type TaskItem, type TaskListProps } from "./tui/progress/TaskList.js";
export { SelectList, type SelectItem, type SelectListProps } from "./tui/inputs/SelectList.js";
export { MultiSelectList, type MultiSelectListProps } from "./tui/inputs/MultiSelectList.js";
export { TextInput, type TextInputProps } from "./tui/inputs/TextInput.js";
export { Collapsible, type CollapsibleProps } from "./tui/layout/Collapsible.js";
export { ScrollView, type ScrollViewProps } from "./tui/layout/ScrollView.js";
export { DiffView, type DiffViewProps } from "./tui/data-display/DiffView.js";
export { Markdown, type MarkdownProps } from "./tui/data-display/Markdown.js";
export { PromptInput, type PromptInputProps } from "./tui/inputs/PromptInput.js";
export type { CompletionItem, CompletionTrigger } from "./tui/inputs/prompt-completion.js";
export {
  AddonErrorBoundary,
  type AddonErrorBoundaryProps,
} from "./tui/boundary/AddonErrorBoundary.js";
export { mountTui, type MountTuiOptions } from "./tui/runtime/mount-tui.js";
export { renderToString, type RenderToStringOptions } from "./tui/runtime/render-to-string.js";
