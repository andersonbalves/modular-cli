import { hardWrap } from "@modular-cli/ui-core";
import { Box, Text as InkText, useInput } from "ink";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import { Text } from "../data-display/data-display.js";
import { useBackHandler, useTextCapture } from "../providers/KeymapProvider.js";
import { useTerminalColumns } from "../providers/TerminalProvider.js";
import { useTheme } from "../providers/ThemeProvider.js";
import {
  findActiveTrigger,
  type CompletionItem,
  type CompletionTrigger,
} from "./prompt-completion.js";
import { initialPromptState, isSubmittable, promptReducer } from "./prompt.state.js";

export interface PromptInputProps {
  /**
   * Called with the text when the user presses `enter` on non-blank text; the field is then cleared.
   * Return `false` to refuse the text: it stays in the field.
   */
  readonly onSubmit: (text: string) => void | false;
  /**
   * Muted text shown while the field is empty.
   *
   * @defaultValue `""`
   */
  readonly placeholder?: string;
  /** Completion triggers such as `/` and `@`. */
  readonly triggers?: readonly CompletionTrigger[];
  /**
   * How many completion items show at once.
   *
   * @defaultValue `6`
   */
  readonly maxItems?: number;
  /**
   * Whether the field reads the keyboard.
   *
   * @defaultValue `true`
   */
  readonly isFocused?: boolean;
}

const PREFIX = "❭ ";
const CONTINUATION = "  ";

interface Row {
  readonly text: string;
  /** Position of the cursor inside `text` (code points), when it is on this row. */
  readonly cursor?: number;
}

/** Splits text into rows of at most `width` code points, leaving one cell free for the cursor. */
const toRows = (value: string, cursor: number, width: number): Row[] => {
  const rows: Row[] = [];
  let offset = 0;
  for (const line of value.split("\n")) {
    const length = [...line].length;
    const pieces = hardWrap(line, width);
    let start = 0;
    pieces.forEach((piece, index) => {
      const size = [...piece].length;
      const last = index === pieces.length - 1;
      const within =
        cursor >= offset + start &&
        (cursor < offset + start + size || (last && cursor <= offset + length));
      rows.push(within ? { text: piece, cursor: cursor - offset - start } : { text: piece });
      start += size;
    });
    offset += length + 1;
  }
  return rows;
};

export const PromptInput = ({
  onSubmit,
  placeholder = "",
  triggers = [],
  maxItems = 6,
  isFocused = true,
}: PromptInputProps) => {
  const [state, dispatch] = useReducer(promptReducer, undefined, () => initialPromptState());
  const { colorEnabled } = useTheme();
  const columns = useTerminalColumns();
  useTextCapture(isFocused);

  const active = useMemo(
    () => findActiveTrigger(state.value, state.cursor, triggers),
    [state.value, state.cursor, triggers],
  );
  const key =
    active === undefined ? undefined : `${active.trigger.char}:${active.from}:${active.query}`;
  const triggerKey = active === undefined ? undefined : `${active.trigger.char}:${active.from}`;
  const [dismissed, setDismissed] = useState<string | undefined>(undefined);
  const [answer, setAnswer] = useState<{ key: string; items: readonly CompletionItem[] }>();
  const [selected, setSelected] = useState(0);

  // A dismissed list stays closed until the trigger itself changes.
  useEffect(() => {
    if (dismissed !== undefined && dismissed !== triggerKey) setDismissed(undefined);
  }, [dismissed, triggerKey]);

  const request = useRef(0);
  useEffect(() => {
    if (active === undefined || key === undefined) return undefined;
    const controller = new AbortController();
    request.current += 1;
    const mine = request.current;
    active.trigger
      .provider(active.query, controller.signal)
      .then((items) => {
        if (mine === request.current && !controller.signal.aborted) {
          setAnswer({ key, items });
          setSelected(0);
        }
      })
      .catch(() => {
        if (mine === request.current && !controller.signal.aborted) setAnswer({ key, items: [] });
      });
    return () => controller.abort();
  }, [active, key]);

  const open = active !== undefined && dismissed !== triggerKey;
  const loading = open && answer?.key !== key;
  const items = open && !loading ? (answer?.items ?? []) : [];
  useBackHandler(() => setDismissed(triggerKey), open && isFocused);

  const accept = (item: CompletionItem): void => {
    if (active === undefined) return;
    dispatch({ type: "replace", from: active.from, to: state.cursor, text: `${item.insertText} ` });
  };

  useInput(
    (input, k) => {
      if (k.escape || (k.ctrl && input !== "j" && input !== "a" && input !== "e")) return;
      const list = items.length > 0;
      if (k.tab) {
        const item = items[selected];
        if (item !== undefined) accept(item);
      } else if (k.return) {
        if (k.meta || k.shift) dispatch({ type: "newline" });
        else if (list) accept(items[selected] ?? (items[0] as CompletionItem));
        else if (isSubmittable(state.value)) {
          if (onSubmit(state.value) !== false) dispatch({ type: "submit" });
        }
      } else if (input === "\n" || (k.ctrl && input === "j")) dispatch({ type: "newline" });
      else if (k.upArrow) {
        if (list) setSelected((index) => Math.max(0, index - 1));
        else dispatch({ type: "up" });
      } else if (k.downArrow) {
        if (list) setSelected((index) => Math.min(items.length - 1, index + 1));
        else dispatch({ type: "down" });
      } else if (k.leftArrow) dispatch({ type: "left" });
      else if (k.rightArrow) dispatch({ type: "right" });
      else if (k.home || (k.ctrl && input === "a")) dispatch({ type: "home" });
      else if (k.end || (k.ctrl && input === "e")) dispatch({ type: "end" });
      else if (k.backspace) dispatch({ type: "backspace" });
      else if (k.delete) dispatch({ type: "delete" });
      else if (input !== "" && !k.meta) dispatch({ type: "insert", text: input });
    },
    { isActive: isFocused },
  );

  const width = Math.max(1, columns - PREFIX.length - 1);
  const rows = toRows(state.value, state.cursor, width);
  const first = Math.max(0, Math.min(selected - maxItems + 1, items.length - maxItems));
  const visible = items.slice(first, first + maxItems);

  return (
    <Box flexDirection="column">
      {loading ? <Text tone="text.muted">carregando…</Text> : null}
      {open && !loading && items.length === 0 ? <Text tone="text.muted">sem sugestões</Text> : null}
      {visible.map((item, index) => {
        const current = first + index === selected;
        const line = `${current ? "❯" : " "} ${item.label}${item.detail === undefined ? "" : `  ${item.detail}`}`;
        return (
          <Text
            key={`${item.insertText}:${first + index}`}
            tone={current ? "accent" : "text.muted"}
          >
            {[...line].slice(0, Math.max(1, columns)).join("")}
          </Text>
        );
      })}
      {state.value === "" && placeholder !== "" ? (
        <Text>
          {PREFIX}
          <Text tone="text.muted">{[...placeholder].slice(0, width).join("")}</Text>
        </Text>
      ) : (
        rows.map((row, index) => (
          <Box key={index}>
            <Text>{index === 0 ? PREFIX : CONTINUATION}</Text>
            <Cursor row={row} colorEnabled={colorEnabled} />
          </Box>
        ))
      )}
    </Box>
  );
};

const Cursor = ({ row, colorEnabled }: { readonly row: Row; readonly colorEnabled: boolean }) => {
  if (row.cursor === undefined) return <Text>{row.text}</Text>;
  const chars = [...row.text];
  const before = chars.slice(0, row.cursor).join("");
  const at = chars[row.cursor] ?? " ";
  const after = chars.slice(row.cursor + 1).join("");
  return (
    <>
      <Text>{before}</Text>
      {colorEnabled ? <InkText inverse>{at}</InkText> : <Text>{at === " " ? "▏" : `▏${at}`}</Text>}
      <Text>{after}</Text>
    </>
  );
};
