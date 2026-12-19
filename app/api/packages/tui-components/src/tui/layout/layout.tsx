import { Box, Text as InkText } from "ink";
import type { ReactNode } from "react";
import { useTokenStyle } from "../providers/ThemeProvider.js";

export interface StackProps {
  /**
   * Empty lines (`Stack`) or columns (`Row`) between children.
   *
   * @defaultValue `0` for `Stack`, `1` for `Row`
   */
  readonly gap?: number;
  /** The elements to lay out. */
  readonly children?: ReactNode;
}

/** Children one under another. */
export const Stack = ({ gap = 0, children }: StackProps) => (
  <Box flexDirection="column" gap={gap}>
    {children}
  </Box>
);

/** Children side by side. */
export const Row = ({ gap = 1, children }: StackProps) => (
  <Box flexDirection="row" gap={gap}>
    {children}
  </Box>
);

export interface PanelProps {
  /** Bold title on the first line inside the border. Omit for no title. */
  readonly title?: string;
  /**
   * Theme token that colors the border and the title.
   *
   * @defaultValue `"border"`
   */
  readonly tone?:
    | "border"
    | "status.error"
    | "status.warning"
    | "status.success"
    | "status.info"
    | "accent";
  /** Panel content. */
  readonly children?: ReactNode;
}

export const Panel = ({ title, tone = "border", children }: PanelProps) => {
  const style = useTokenStyle(tone);
  return (
    <Box
      flexDirection="column"
      borderStyle="round"
      paddingX={1}
      {...(style.color === undefined ? {} : { borderColor: style.color })}
    >
      {title === undefined ? null : (
        <InkText bold {...(style.color === undefined ? {} : { color: style.color })}>
          {title}
        </InkText>
      )}
      {children}
    </Box>
  );
};

/** A horizontal rule as wide as its container. */
export const Divider = () => {
  const style = useTokenStyle("border");
  return (
    <Box
      borderStyle="single"
      borderTop
      borderBottom={false}
      borderLeft={false}
      borderRight={false}
      {...(style.color === undefined ? {} : { borderColor: style.color })}
    />
  );
};

export interface KeyHint {
  /** The key as the user reads it, such as `enter` or `↑/↓`. */
  readonly key: string;
  /** What the key does, such as `select`. */
  readonly label: string;
}

/** `enter confirmar · esc voltar`: the keys that work on this screen. */
export const KeyHintBar = ({
  hints,
}: {
  /** The shortcuts to show, left to right. */
  readonly hints: readonly KeyHint[];
}) => {
  const key = useTokenStyle("accent");
  const label = useTokenStyle("text.secondary");
  return (
    <Box gap={2}>
      {hints.map((hint) => (
        <InkText key={hint.key}>
          <InkText {...key}>{hint.key}</InkText>
          <InkText {...label}> {hint.label}</InkText>
        </InkText>
      ))}
    </Box>
  );
};
