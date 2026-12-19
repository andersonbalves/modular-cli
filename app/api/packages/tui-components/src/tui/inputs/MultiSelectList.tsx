import { Box, useInput } from "ink";
import { useEffect, useReducer } from "react";
import { Text } from "../data-display/data-display.js";
import type { SelectItem } from "./SelectList.js";
import { initialMultiSelectState, multiSelectReducer } from "./multi-select.state.js";

export interface MultiSelectListProps<T> {
  /** The rows to check. */
  readonly items: readonly SelectItem<T>[];
  /** Called with the checked values when the user presses enter. */
  readonly onSubmit: (values: readonly T[]) => void;
  /**
   * Indices of the rows checked at start.
   *
   * @defaultValue `[]`
   */
  readonly initialSelected?: readonly number[];
  /**
   * Rows shown at once; the list scrolls past it.
   *
   * @defaultValue `7`
   */
  readonly visibleCount?: number;
  /**
   * Whether the list reads the keyboard. Only one input should be focused at a time.
   *
   * @defaultValue `true`
   */
  readonly isFocused?: boolean;
}

export const MultiSelectList = <T,>({
  items,
  onSubmit,
  initialSelected = [],
  visibleCount = 7,
  isFocused = true,
}: MultiSelectListProps<T>) => {
  const [state, dispatch] = useReducer(multiSelectReducer, undefined, () =>
    initialMultiSelectState(items.length, visibleCount, initialSelected),
  );
  useEffect(() => {
    dispatch({ type: "resize", count: items.length, visible: visibleCount });
  }, [items.length, visibleCount]);

  useInput(
    (input, key) => {
      if (key.upArrow || input === "k") dispatch({ type: "up" });
      else if (key.downArrow || input === "j") dispatch({ type: "down" });
      else if (key.pageUp) dispatch({ type: "pageUp" });
      else if (key.pageDown) dispatch({ type: "pageDown" });
      else if (key.home) dispatch({ type: "home" });
      else if (key.end) dispatch({ type: "end" });
      else if (input === " ") dispatch({ type: "toggle" });
      else if (input === "a") dispatch({ type: "toggleAll" });
      else if (key.return) {
        onSubmit(
          state.selected.flatMap((index) =>
            items[index] === undefined ? [] : [items[index].value],
          ),
        );
      }
    },
    { isActive: isFocused },
  );

  const shown = items.slice(state.start, state.start + state.visible);
  return (
    <Box flexDirection="column">
      {shown.map((item, offset) => {
        const index = state.start + offset;
        const active = index === state.cursor;
        return (
          <Text key={index} tone={active ? "selection" : "text.primary"} bold={active}>
            {active ? "❯" : " "} [{state.selected.includes(index) ? "x" : " "}] {item.label}
          </Text>
        );
      })}
      {items.length > state.visible ? (
        <Text tone="text.muted">
          {state.cursor + 1}/{items.length} · {state.selected.length} marcado(s)
        </Text>
      ) : null}
    </Box>
  );
};
