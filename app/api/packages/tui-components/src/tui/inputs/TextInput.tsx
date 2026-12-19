import { Box, Text as InkText, useInput } from "ink";
import { useReducer } from "react";
import { Text } from "../data-display/data-display.js";
import { useTextCapture } from "../providers/KeymapProvider.js";
import { useTheme } from "../providers/ThemeProvider.js";
import { initialTextInputState, textInputReducer } from "./text-input.state.js";

export interface TextInputProps {
  /**
   * Text the field starts with.
   *
   * @defaultValue `""`
   */
  readonly initialValue?: string;
  /**
   * Muted text shown while the field is empty.
   *
   * @defaultValue `""`
   */
  readonly placeholder?: string;
  /** Called with the whole value after every edit. */
  readonly onChange?: (value: string) => void;
  /** Called with the value when the user presses enter. */
  readonly onSubmit?: (value: string) => void;
  /**
   * Whether the field reads the keyboard. Only one input should be focused at a time.
   *
   * @defaultValue `true`
   */
  readonly isFocused?: boolean;
}

export const TextInput = ({
  initialValue = "",
  placeholder = "",
  onChange,
  onSubmit,
  isFocused = true,
}: TextInputProps) => {
  const [state, dispatch] = useReducer(textInputReducer, initialValue, initialTextInputState);
  const { colorEnabled } = useTheme();
  useTextCapture(isFocused);

  useInput(
    (input, key) => {
      if (key.ctrl || key.meta || key.escape || key.tab || key.upArrow || key.downArrow) return;
      const apply = (action: Parameters<typeof textInputReducer>[1]): void => {
        const next = textInputReducer(state, action);
        dispatch(action);
        if (next.value !== state.value) onChange?.(next.value);
      };
      if (key.return) onSubmit?.(state.value);
      else if (key.leftArrow) apply({ type: "left" });
      else if (key.rightArrow) apply({ type: "right" });
      else if (key.home) apply({ type: "home" });
      else if (key.end) apply({ type: "end" });
      else if (key.backspace) apply({ type: "backspace" });
      else if (key.delete) apply({ type: "delete" });
      else if (input !== "") apply({ type: "insert", text: input });
    },
    { isActive: isFocused },
  );

  const chars = [...state.value];
  if (chars.length === 0 && placeholder !== "") {
    return <Text tone="text.muted">{placeholder}</Text>;
  }
  const before = chars.slice(0, state.cursor).join("");
  const at = chars[state.cursor] ?? " ";
  const after = chars.slice(state.cursor + 1).join("");
  return (
    <Box>
      <Text>{before}</Text>
      {colorEnabled ? <InkText inverse>{at}</InkText> : <Text>{at === " " ? "▏" : `▏${at}`}</Text>}
      <Text>{after}</Text>
    </Box>
  );
};
