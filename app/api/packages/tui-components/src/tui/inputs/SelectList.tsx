import { Box, useInput } from "ink";
import { useReducer, useEffect } from "react";
import { Text } from "../data-display/data-display.js";
import { initialListState, listReducer } from "./list.state.js";

export interface SelectItem<T> {
  readonly label: string;
  readonly value: T;
  readonly hint?: string;
}

export interface SelectListProps<T> {
  readonly items: readonly SelectItem<T>[];
  readonly onSelect: (value: T) => void;
  /** Rows shown at once. Default 7. */
  readonly visibleCount?: number;
  readonly isFocused?: boolean;
}

export const SelectList = <T,>({
  items,
  onSelect,
  visibleCount = 7,
  isFocused = true,
}: SelectListProps<T>) => {
  const [state, dispatch] = useReducer(listReducer, undefined, () =>
    initialListState(items.length, visibleCount),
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
      else if (key.return) {
        const item = items[state.cursor];
        if (item !== undefined) onSelect(item.value);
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
          <Box key={index} gap={1}>
            <Text tone={active ? "selection" : "text.primary"} bold={active}>
              {active ? "❯" : " "} {item.label}
            </Text>
            {item.hint === undefined ? null : <Text tone="text.muted">{item.hint}</Text>}
          </Box>
        );
      })}
      {items.length > state.visible ? (
        <Text tone="text.muted">
          {state.cursor + 1}/{items.length}
        </Text>
      ) : null}
    </Box>
  );
};
