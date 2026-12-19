/** Multi-line prompt text with submitted history (REQ-TUI-11). `cursor` is a position between code points. */
export interface PromptState {
  readonly value: string;
  readonly cursor: number;
  /** Submitted texts, oldest first. */
  readonly history: readonly string[];
  /** Index into `history` while browsing, or `null` while editing the draft. */
  readonly browsing: number | null;
  /** The text typed before browsing started, restored when browsing ends. */
  readonly draft: string;
}

export type PromptAction =
  | { readonly type: "insert"; readonly text: string }
  | { readonly type: "newline" | "backspace" | "delete" | "left" | "right" | "home" | "end" }
  | { readonly type: "up" | "down" }
  | { readonly type: "replace"; readonly from: number; readonly to: number; readonly text: string }
  | { readonly type: "set"; readonly value: string }
  | { readonly type: "submit" };

export const initialPromptState = (value = ""): PromptState => ({
  value,
  cursor: [...value].length,
  history: [],
  browsing: null,
  draft: "",
});

/** Control characters other than the line break never enter the field; `\r\n` and `\r` become `\n`. */
// oxlint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f]/g;
const clean = (text: string): string => text.replace(/\r\n?/g, "\n").replace(CONTROL, "");

/** Start and end (exclusive) of the line holding `cursor`, in code points. */
const lineBounds = (chars: readonly string[], cursor: number): readonly [number, number] => {
  let start = cursor;
  while (start > 0 && chars[start - 1] !== "\n") start -= 1;
  let end = cursor;
  while (end < chars.length && chars[end] !== "\n") end += 1;
  return [start, end];
};

const edit = (state: PromptState, chars: string[], cursor: number): PromptState => ({
  ...state,
  value: chars.join(""),
  cursor,
  browsing: null,
});

const show = (state: PromptState, value: string, browsing: number | null): PromptState => ({
  ...state,
  value,
  cursor: [...value].length,
  browsing,
});

export const promptReducer = (state: PromptState, action: PromptAction): PromptState => {
  const chars = [...state.value];
  switch (action.type) {
    case "insert": {
      const text = [...clean(action.text)];
      if (text.length === 0) return state;
      chars.splice(state.cursor, 0, ...text);
      return edit(state, chars, state.cursor + text.length);
    }
    case "newline":
      chars.splice(state.cursor, 0, "\n");
      return edit(state, chars, state.cursor + 1);
    case "backspace":
      if (state.cursor === 0) return state;
      chars.splice(state.cursor - 1, 1);
      return edit(state, chars, state.cursor - 1);
    case "delete":
      if (state.cursor >= chars.length) return state;
      chars.splice(state.cursor, 1);
      return edit(state, chars, state.cursor);
    case "left":
      return { ...state, cursor: Math.max(0, state.cursor - 1) };
    case "right":
      return { ...state, cursor: Math.min(chars.length, state.cursor + 1) };
    case "home":
      return { ...state, cursor: lineBounds(chars, state.cursor)[0] };
    case "end":
      return { ...state, cursor: lineBounds(chars, state.cursor)[1] };
    case "up": {
      const [start] = lineBounds(chars, state.cursor);
      if (start > 0) {
        const column = state.cursor - start;
        const [prevStart, prevEnd] = lineBounds(chars, start - 1);
        return { ...state, cursor: Math.min(prevStart + column, prevEnd) };
      }
      if (state.history.length === 0) return state;
      if (state.browsing === null) {
        return show(
          { ...state, draft: state.value },
          state.history.at(-1) ?? "",
          state.history.length - 1,
        );
      }
      if (state.browsing === 0) return state;
      return show(state, state.history[state.browsing - 1] ?? "", state.browsing - 1);
    }
    case "down": {
      const [, end] = lineBounds(chars, state.cursor);
      if (end < chars.length) {
        const [start] = lineBounds(chars, state.cursor);
        const column = state.cursor - start;
        const [nextStart, nextEnd] = lineBounds(chars, end + 1);
        return { ...state, cursor: Math.min(nextStart + column, nextEnd) };
      }
      if (state.browsing === null) return state;
      if (state.browsing >= state.history.length - 1) return show(state, state.draft, null);
      return show(state, state.history[state.browsing + 1] ?? "", state.browsing + 1);
    }
    case "replace": {
      const from = Math.max(0, Math.min(action.from, chars.length));
      const to = Math.max(from, Math.min(action.to, chars.length));
      const text = [...clean(action.text)];
      chars.splice(from, to - from, ...text);
      return edit(state, chars, from + text.length);
    }
    case "submit":
      return submitPrompt(state);
    case "set":
      return { ...state, ...show(state, clean(action.value), null), draft: "" };
  }
};

/** Whether `value` has something other than spaces and line breaks. */
export const isSubmittable = (value: string): boolean => value.trim() !== "";

/** The state after submitting: the field is cleared and the text joins the history. Blank text changes nothing. */
export const submitPrompt = (state: PromptState): PromptState =>
  isSubmittable(state.value)
    ? { value: "", cursor: 0, history: [...state.history, state.value], browsing: null, draft: "" }
    : state;
