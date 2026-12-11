import { Box, Text as InkText } from "ink";
import { useEffect, useState, type ReactNode } from "react";
import {
  tableLines,
  type TableCellValue,
  type TableColumn,
} from "../../domain/layout/table-lines.js";
import { treeLines, type TreeNode } from "../../domain/layout/tree-lines.js";
import type { ThemeToken } from "../../domain/theme/tokens.js";
import { useTerminalColumns } from "../providers/TerminalProvider.js";
import { useTokenStyle } from "../providers/ThemeProvider.js";

export interface TextProps {
  readonly tone?: ThemeToken;
  readonly bold?: boolean;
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

export type Kind = "success" | "error" | "warning" | "info";

const KIND: Record<
  Kind,
  { readonly token: ThemeToken; readonly symbol: string; readonly label: string }
> = {
  success: { token: "status.success", symbol: "✔", label: "Sucesso" },
  error: { token: "status.error", symbol: "✖", label: "Erro" },
  warning: { token: "status.warning", symbol: "▲", label: "Aviso" },
  info: { token: "status.info", symbol: "ℹ", label: "Info" },
};

export interface BadgeProps {
  readonly kind?: Kind | "neutral";
  readonly children?: ReactNode;
}

export const Badge = ({ kind = "neutral", children }: BadgeProps) => (
  <Text tone={kind === "neutral" ? "text.secondary" : KIND[kind].token}>[{children}]</Text>
);

export interface StatusAlertProps {
  readonly kind: Kind;
  readonly children?: ReactNode;
}

/** A status line. The symbol and the label carry the meaning, so it reads the same without color (REQ-TUI-03). */
export const StatusAlert = ({ kind, children }: StatusAlertProps) => {
  const { token, symbol, label } = KIND[kind];
  return (
    <Box gap={1}>
      <Text tone={token} bold>
        {symbol} {label}:
      </Text>
      <Text>{children}</Text>
    </Box>
  );
};

const FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"] as const;

export const Spinner = ({ label }: { readonly label?: string }) => {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setFrame((current) => (current + 1) % FRAMES.length), 80);
    return () => clearInterval(timer);
  }, []);
  return (
    <Box gap={1}>
      <Text tone="accent">{FRAMES[frame]}</Text>
      {label === undefined ? null : <Text>{label}</Text>}
    </Box>
  );
};

export interface DataTableProps {
  readonly columns: readonly TableColumn[];
  readonly rows: readonly Readonly<Record<string, TableCellValue>>[];
  /** Width in columns. Default: the terminal width. */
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

export const TreeView = ({ nodes }: { readonly nodes: readonly TreeNode[] }) => (
  <Box flexDirection="column">
    {treeLines(nodes).map((line, index) => (
      <Text key={index} tone={line.depth === 0 ? "text.primary" : "text.secondary"}>
        {line.text}
      </Text>
    ))}
  </Box>
);
