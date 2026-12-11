import { listReducer, initialListState, type ListAction, type ListState } from "./list.state.js";

export interface MultiSelectState extends ListState {
  /** Indices of the checked items, ascending. */
  readonly selected: readonly number[];
}

export type MultiSelectAction =
  | ListAction
  | { readonly type: "toggle" }
  | { readonly type: "toggleAll" };

export const initialMultiSelectState = (
  count: number,
  visible: number,
  selected: readonly number[] = [],
): MultiSelectState => ({
  ...initialListState(count, visible),
  selected: [...new Set(selected)]
    .filter((index) => index >= 0 && index < count)
    .toSorted((a, b) => a - b),
});

export const multiSelectReducer = (
  state: MultiSelectState,
  action: MultiSelectAction,
): MultiSelectState => {
  switch (action.type) {
    case "toggle": {
      if (state.count === 0) return state;
      const checked = state.selected.includes(state.cursor);
      const selected = checked
        ? state.selected.filter((index) => index !== state.cursor)
        : [...state.selected, state.cursor].toSorted((a, b) => a - b);
      return { ...state, selected };
    }
    case "toggleAll":
      return {
        ...state,
        selected:
          state.selected.length === state.count
            ? []
            : Array.from({ length: state.count }, (_, index) => index),
      };
    case "resize": {
      const list = listReducer(state, action);
      return { ...list, selected: state.selected.filter((index) => index < list.count) };
    }
    default:
      return { ...listReducer(state, action), selected: state.selected };
  }
};
