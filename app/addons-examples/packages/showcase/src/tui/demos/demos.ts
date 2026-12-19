import type { ComponentType } from "react";
import {
  BadgeDemo,
  DataTableDemo,
  SpinnerDemo,
  StatusAlertDemo,
  TextDemo,
  TreeViewDemo,
} from "./data-display.demos.js";
import type { DemoProps } from "./demo-types.js";
import { MultiSelectListDemo, SelectListDemo, TextInputDemo } from "./inputs.demos.js";
import {
  DividerDemo,
  KeyHintBarDemo,
  PanelDemo,
  RowDemo,
  ScrollViewDemo,
  StackDemo,
} from "./layout.demos.js";
import { CollapsibleDemo, DiffViewDemo, MarkdownDemo, PromptInputDemo } from "./prompt.demos.js";
import { ProgressBarDemo, TaskListDemo } from "./progress.demos.js";

/** One demo per `component` catalog entry, by id (REQ-SHOW-06). */
export const DEMOS: Readonly<Record<string, ComponentType<DemoProps>>> = {
  Stack: StackDemo,
  Row: RowDemo,
  Panel: PanelDemo,
  Divider: DividerDemo,
  KeyHintBar: KeyHintBarDemo,
  Text: TextDemo,
  Badge: BadgeDemo,
  StatusAlert: StatusAlertDemo,
  Spinner: SpinnerDemo,
  DataTable: DataTableDemo,
  TreeView: TreeViewDemo,
  ProgressBar: ProgressBarDemo,
  TaskList: TaskListDemo,
  SelectList: SelectListDemo,
  MultiSelectList: MultiSelectListDemo,
  TextInput: TextInputDemo,
  PromptInput: PromptInputDemo,
  Markdown: MarkdownDemo,
  DiffView: DiffViewDemo,
  Collapsible: CollapsibleDemo,
  ScrollView: ScrollViewDemo,
};

/** The demos that take the keyboard when the preview is focused. */
export const INTERACTIVE_DEMOS: ReadonlySet<string> = new Set([
  "SelectList",
  "MultiSelectList",
  "TextInput",
  "PromptInput",
  "Collapsible",
  "ScrollView",
]);
