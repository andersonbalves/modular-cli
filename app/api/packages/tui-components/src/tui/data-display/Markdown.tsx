import type { ThemeToken } from "@modular-cli/ui-core";
import { Box, Text as InkText } from "ink";
import { useMemo } from "react";
import {
  markdownLines,
  type MarkdownSpan,
  type MarkdownStyle,
} from "../../domain/markdown/markdown.js";
import { useTerminalColumns } from "../providers/TerminalProvider.js";
import { useTokenStyle } from "../providers/ThemeProvider.js";

export interface MarkdownProps {
  /** CommonMark text. Incomplete text (a stream in progress) renders without error. */
  readonly children: string;
  /**
   * Width to wrap at.
   *
   * @defaultValue the terminal width
   */
  readonly width?: number;
}

const TONE: Readonly<Record<MarkdownStyle, ThemeToken>> = {
  plain: "text.primary",
  heading: "accent",
  strong: "text.primary",
  em: "text.primary",
  del: "text.muted",
  code: "status.info",
  link: "status.info",
  quote: "text.secondary",
  muted: "text.muted",
  codeBlock: "status.info",
};

const Part = ({ part }: { readonly part: MarkdownSpan }) => {
  const style = useTokenStyle(TONE[part.style]);
  return (
    <InkText
      {...style}
      {...(part.style === "strong" || part.style === "heading" ? { bold: true } : {})}
      {...(part.style === "em" ? { italic: true } : {})}
      {...(part.style === "del" ? { strikethrough: true } : {})}
      {...(part.style === "link" ? { underline: true } : {})}
    >
      {part.text}
    </InkText>
  );
};

/** Markdown rendered with semantic tokens and symbols that survive `NO_COLOR` (REQ-TUI-13). */
export const Markdown = ({ children, width }: MarkdownProps) => {
  const columns = useTerminalColumns();
  const lines = useMemo(
    () => markdownLines(children, width ?? columns),
    [children, width, columns],
  );
  return (
    <Box flexDirection="column">
      {lines.map((line, row) => (
        <Box key={row}>
          {line.length === 0 ? (
            <InkText> </InkText>
          ) : (
            line.map((part, index) => <Part key={index} part={part} />)
          )}
        </Box>
      ))}
    </Box>
  );
};
