import { viewportWindow } from "../../domain/layout/viewport-window.js";

/** Cursor and scroll position of a list longer than its viewport. */
export interface ListState {
  readonly count: number;
  readonly visible: number;
  readonly cursor: number;
  /** First visible index. */
  readonly start: number;
}

export type ListAction =
  | { readonly type: "up" | "down" | "home" | "end" | "pageUp" | "pageDown" }
  | { readonly type: "resize"; readonly count: number; readonly visible: number };

export const initialListState = (count: number, visible: number): ListState =>
  settle({ count, visible, cursor: 0, start: 0 });

const settle = (state: ListState): ListState => {
  const count = Math.max(0, state.count);
  const cursor = count === 0 ? 0 : Math.min(Math.max(state.cursor, 0), count - 1);
  const { start } = viewportWindow(count, Math.max(1, state.visible), cursor, state.start);
  return { count, visible: Math.max(1, state.visible), cursor, start };
};

export const listReducer = (state: ListState, action: ListAction): ListState => {
  switch (action.type) {
    case "up":
      return settle({ ...state, cursor: state.cursor - 1 });
    case "down":
      return settle({ ...state, cursor: state.cursor + 1 });
    case "home":
      return settle({ ...state, cursor: 0 });
    case "end":
      return settle({ ...state, cursor: state.count - 1 });
    case "pageUp":
      return settle({ ...state, cursor: state.cursor - state.visible });
    case "pageDown":
      return settle({ ...state, cursor: state.cursor + state.visible });
    case "resize":
      return settle({ ...state, count: action.count, visible: action.visible });
  }
};
