import { Box, Text as InkText } from "ink";
import { useEffect, useState, type ReactNode } from "react";
import {
  SPINNER_FRAMES,
  SPINNER_INTERVAL_MS,
  STATUS_KINDS,
  renderBlockLines,
  tableLines,
  treeLines,
  type StatusLevel,
  type TableCellValue,
  type TableColumn,
  type ThemeToken,
  type TreeNode,
} from "@modular-cli/ui-core";
import { useTerminalColumns } from "../providers/TerminalProvider.js";
import { useTokenStyle } from "../providers/ThemeProvider.js";

export interface TextProps {
  /**
   * Theme token that colors the text.
   *
   * @defaultValue `"text.primary"`
   */
  readonly tone?: ThemeToken;
  /** Bold text. */
  readonly bold?: boolean;
  /** The text. */
  readonly children?: ReactNode;
}

/** Text colored by a semantic token, never by a literal color. */
export const Text = ({ tone = "text.primary", bold, children }: TextProps) => {
  const style = useTokenStyle(tone);
  return (
    <InkText {...style} {...(bold === undefined ? {} : { bold })}>
      {children}
    </InkText>
  );
};

export type Kind = StatusLevel;

const KIND = STATUS_KINDS;

export interface BadgeProps {
  /**
   * Color of the badge: `success`, `error`, `warning`, `info` or `neutral`.
   *
   * @defaultValue `"neutral"`
   */
  readonly kind?: Kind | "neutral";
  /** Badge text, shown in brackets. */
  readonly children?: ReactNode;
}

export const Badge = ({ kind = "neutral", children }: BadgeProps) => (
  <Text tone={kind === "neutral" ? "text.secondary" : KIND[kind].token}>[{children}]</Text>
);

export interface StatusAlertProps {
  /** Kind of alert: `success`, `error`, `warning` or `info`; sets the symbol, label and color. */
  readonly kind: Kind;
  /** Alert message. A string wraps and hangs under its first word. */
  readonly children?: ReactNode;
}

/** A status line. The symbol and the label carry the meaning, so it reads the same without color (REQ-TUI-03). */
export const StatusAlert = ({ kind, children }: StatusAlertProps) => {
  const { token, symbol, label } = KIND[kind];
  const columns = useTerminalColumns();
  // A text wraps and hangs under its first word exactly as the Host's `status` block does (REQ-VIS-03).
  if (typeof children === "string") {
    const lines = renderBlockLines([{ kind: "status", level: kind, text: children }], columns);
    return (
      <Box flexDirection="column">
        {lines.map((line, index) => (
          <Box key={index}>
            {line.map((part, position) => (
              <Text
                key={position}
                {...(part.token === undefined ? {} : { tone: part.token })}
                {...(part.bold === undefined ? {} : { bold: part.bold })}
              >
                {part.text}
              </Text>
            ))}
          </Box>
        ))}
      </Box>
    );
  }
  return (
    <Box gap={1}>
      <Text tone={token} bold>
        {symbol} {label}:
      </Text>
      <Text>{children}</Text>
    </Box>
  );
};

export const Spinner = ({
  label,
}: {
  /** Text shown after the spinner. Omit for the spinner alone. */
  readonly label?: string;
}) => {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const timer = setInterval(
      () => setFrame((current) => (current + 1) % SPINNER_FRAMES.length),
      SPINNER_INTERVAL_MS,
    );
    return () => clearInterval(timer);
  }, []);
  return (
    <Box gap={1}>
      <Text tone="accent">{SPINNER_FRAMES[frame]}</Text>
      {label === undefined ? null : <Text>{label}</Text>}
    </Box>
  );
};

export interface DataTableProps {
  /** Columns in display order. */
  readonly columns: readonly TableColumn[];
  /** One record per row, read by each column `key`. */
  readonly rows: readonly Readonly<Record<string, TableCellValue>>[];
  /**
   * Width in columns.
   *
   * @defaultValue the terminal width
   */
  readonly width?: number;
}

/** A table that always fits the terminal: the widest columns shrink and cells are cut with an ellipsis. */
export const DataTable = ({ columns, rows, width }: DataTableProps) => {
  const terminal = useTerminalColumns();
  const lines = tableLines(columns, rows, width ?? terminal);
  return (
    <Box flexDirection="column">
      <Text tone="accent" bold>
        {lines.header}
      </Text>
      <Text tone="border">{lines.rule}</Text>
      {lines.rows.map((line, index) => (
        <Text key={index}>{line}</Text>
      ))}
    </Box>
  );
};

export const TreeView = ({
  nodes,
}: {
  /** Root nodes; each one draws its children indented under it. */
  readonly nodes: readonly TreeNode[];
}) => (
  <Box flexDirection="column">
    {treeLines(nodes).map((line, index) => (
      <Text key={index} tone={line.depth === 0 ? "text.primary" : "text.secondary"}>
        {line.text}
      </Text>
    ))}
  </Box>
);
