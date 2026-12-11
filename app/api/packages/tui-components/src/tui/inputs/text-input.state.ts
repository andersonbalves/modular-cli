/** Editable single-line text. `cursor` is a position between code points. */
export interface TextInputState {
  readonly value: string;
  readonly cursor: number;
}

export type TextInputAction =
  | { readonly type: "insert"; readonly text: string }
  | { readonly type: "backspace" | "delete" | "left" | "right" | "home" | "end" | "clear" };

export const initialTextInputState = (value = ""): TextInputState => ({
  value,
  cursor: [...value].length,
});

/** Control characters and line breaks never enter a single-line field. */
// oxlint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/g;

export const textInputReducer = (
  state: TextInputState,
  action: TextInputAction,
): TextInputState => {
  const chars = [...state.value];
  switch (action.type) {
    case "insert": {
      const text = [...action.text.replace(CONTROL, "")];
      if (text.length === 0) return state;
      chars.splice(state.cursor, 0, ...text);
      return { value: chars.join(""), cursor: state.cursor + text.length };
    }
    case "backspace":
      if (state.cursor === 0) return state;
      chars.splice(state.cursor - 1, 1);
      return { value: chars.join(""), cursor: state.cursor - 1 };
    case "delete":
      if (state.cursor >= chars.length) return state;
      chars.splice(state.cursor, 1);
      return { value: chars.join(""), cursor: state.cursor };
    case "left":
      return { ...state, cursor: Math.max(0, state.cursor - 1) };
    case "right":
      return { ...state, cursor: Math.min(chars.length, state.cursor + 1) };
    case "home":
      return { ...state, cursor: 0 };
    case "end":
      return { ...state, cursor: chars.length };
    case "clear":
      return { value: "", cursor: 0 };
  }
};
