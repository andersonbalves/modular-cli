/** Scrolling of a `ScrollView` (REQ-TUI-17/18); `offset` counts lines scrolled up from the bottom. */
export interface ScrollState {
  readonly offset: number;
  /** Output arrived while scrolled up. */
  readonly unseen: boolean;
  /** Last measured heights, in lines. */
  readonly content: number;
  readonly viewport: number;
}

export type ScrollEvent =
  | { readonly type: "measured"; readonly content: number; readonly viewport: number }
  | { readonly type: "pageUp" | "pageDown" };

export const initialScroll: ScrollState = { offset: 0, unseen: false, content: 0, viewport: 0 };

const clamp = (offset: number, content: number, viewport: number): number =>
  Math.min(Math.max(0, offset), Math.max(0, content - viewport));

/** One page keeps one line of context. */
const page = (viewport: number): number => Math.max(1, viewport - 1);

export const reduceScroll = (state: ScrollState, event: ScrollEvent): ScrollState => {
  switch (event.type) {
    case "measured": {
      if (event.content === state.content && event.viewport === state.viewport) return state;
      const grown = event.content - state.content;
      // Scrolled up, the first visible line stays put: new lines at the bottom and a shorter or
      // taller area would otherwise shift it.
      const scrolledUp = state.offset > 0;
      const offset = clamp(
        scrolledUp ? state.offset + grown + (state.viewport - event.viewport) : state.offset,
        event.content,
        event.viewport,
      );
      return {
        offset,
        unseen: offset > 0 && (state.unseen || (scrolledUp && grown > 0)),
        content: event.content,
        viewport: event.viewport,
      };
    }
    case "pageUp":
      return {
        ...state,
        offset: clamp(state.offset + page(state.viewport), state.content, state.viewport),
      };
    case "pageDown": {
      const offset = clamp(state.offset - page(state.viewport), state.content, state.viewport);
      return { ...state, offset, unseen: offset > 0 && state.unseen };
    }
  }
};
