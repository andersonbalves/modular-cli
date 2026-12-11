import { Box, Text as InkText } from "ink";
import type { ReactNode } from "react";
import { useTokenStyle } from "../providers/ThemeProvider.js";

export interface StackProps {
  readonly gap?: number;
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
  readonly title?: string;
  /** Border and title color token. Default `border`. */
  readonly tone?:
    | "border"
    | "status.error"
    | "status.warning"
    | "status.success"
    | "status.info"
    | "accent";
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
  readonly key: string;
  readonly label: string;
}

/** `enter confirmar · esc voltar`: the keys that work on this screen. */
export const KeyHintBar = ({ hints }: { readonly hints: readonly KeyHint[] }) => {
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
