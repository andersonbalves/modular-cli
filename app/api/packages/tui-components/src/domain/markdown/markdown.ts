import { sanitize } from "@modular-cli/ui-core";
import { Lexer, type Token, type Tokens } from "marked";

/** How a run of text looks; the component maps each to a semantic theme token (REQ-TUI-13). */
export type MarkdownStyle =
  | "plain"
  | "heading"
  | "strong"
  | "em"
  | "del"
  | "code"
  | "link"
  | "quote"
  | "muted"
  | "codeBlock";

export interface MarkdownSpan {
  readonly text: string;
  readonly style: MarkdownStyle;
}

/** One terminal line: spans whose total length never exceeds the width. */
export type MarkdownLine = readonly MarkdownSpan[];

const span = (text: string, style: MarkdownStyle = "plain"): MarkdownSpan => ({ text, style });
const length = (spans: readonly MarkdownSpan[]): number =>
  spans.reduce((total, part) => total + [...part.text].length, 0);

const inline = (
  tokens: readonly Token[] | undefined,
  base: MarkdownStyle = "plain",
): MarkdownSpan[] =>
  (tokens ?? []).flatMap((token): MarkdownSpan[] => {
    switch (token.type) {
      case "strong":
        return inline((token as Tokens.Strong).tokens, "strong");
      case "em":
        return inline((token as Tokens.Em).tokens, "em");
      case "del":
        return inline((token as Tokens.Del).tokens, "del");
      case "codespan":
        return [span((token as Tokens.Codespan).text, "code")];
      case "br":
        return [span("\n", base)];
      case "link": {
        const link = token as Tokens.Link;
        const label = inline(link.tokens, "link");
        const shown = label.map((part) => part.text).join("");
        return shown === link.href ? label : [...label, span(` (${link.href})`, "muted")];
      }
      case "image":
        return [span((token as Tokens.Image).text, "muted")];
      default: {
        const nested = (token as { tokens?: Token[] }).tokens;
        if (nested !== undefined) return inline(nested, base);
        const text = (token as { text?: string }).text ?? (token as { raw: string }).raw;
        return [span(text, base)];
      }
    }
  });

/** Greedy word wrap of styled spans; `\n` forces a break and a word longer than the width is split. */
const wrapSpans = (spans: readonly MarkdownSpan[], width: number): MarkdownLine[] => {
  const lines: MarkdownSpan[][] = [[]];
  let used = 0;
  const current = (): MarkdownSpan[] => lines[lines.length - 1] as MarkdownSpan[];
  const breakLine = (): void => {
    lines.push([]);
    used = 0;
  };
  for (const part of spans) {
    for (const piece of part.text.split(/(\n|\s+)/)) {
      if (piece === "") continue;
      if (piece === "\n") {
        breakLine();
        continue;
      }
      if (/^\s+$/.test(piece)) {
        if (used > 0 && used + 1 <= width) {
          current().push(span(" ", part.style));
          used += 1;
        }
        continue;
      }
      let letters = [...piece];
      if (used > 0 && used + letters.length > width) {
        const line = current();
        if (line.at(-1)?.text === " ") line.pop();
        breakLine();
      }
      while (letters.length > width) {
        current().push(span(letters.slice(0, width).join(""), part.style));
        letters = letters.slice(width);
        breakLine();
      }
      current().push(span(letters.join(""), part.style));
      used += letters.length;
    }
  }
  return lines.map((line) => (line.at(-1)?.text === " " ? line.slice(0, -1) : line));
};

const cut = (spans: readonly MarkdownSpan[], width: number, ellipsis = false): MarkdownLine => {
  if (length(spans) <= width) return spans;
  const out: MarkdownSpan[] = [];
  let left = ellipsis ? Math.max(0, width - 1) : width;
  for (const part of spans) {
    const letters = [...part.text];
    if (left <= 0) break;
    out.push(span(letters.slice(0, left).join(""), part.style));
    left -= letters.length;
  }
  if (ellipsis && width > 0) out.push(span("…", "muted"));
  return out;
};

const indent = (
  lines: readonly MarkdownLine[],
  first: MarkdownSpan,
  rest: MarkdownSpan,
): MarkdownLine[] => lines.map((line, index) => [index === 0 ? first : rest, ...line]);

const pad = (text: string, size: number): string =>
  text + " ".repeat(Math.max(0, size - [...text].length));

const table = (token: Tokens.Table, width: number): MarkdownLine[] => {
  const rows = [token.header, ...token.rows].map((row) =>
    row.map((cell) =>
      inline(cell.tokens)
        .map((part) => part.text)
        .join(""),
    ),
  );
  const columns = token.header.length;
  const natural = Array.from({ length: columns }, (_, index) =>
    Math.max(1, ...rows.map((row) => [...(row[index] ?? "")].length)),
  );
  const available = Math.max(columns, width - (columns * 3 + 1));
  const scale = Math.min(1, available / natural.reduce((a, b) => a + b, 0));
  const widths = natural.map((size) => Math.max(1, Math.floor(size * scale)));
  const line = (row: readonly string[], style: MarkdownStyle): MarkdownLine =>
    cut(
      [
        span("│", "muted"),
        ...row.flatMap((cell, index) => {
          const size = widths[index] ?? 1;
          const shown =
            [...cell].length > size
              ? `${[...cell].slice(0, Math.max(0, size - 1)).join("")}…`
              : cell;
          return [span(` ${pad(shown, size)} `, style), span("│", "muted")];
        }),
      ],
      width,
    );
  const rule = cut(
    [span(`├${widths.map((size) => "─".repeat(size + 2)).join("┼")}┤`, "muted")],
    width,
  );
  const [header, ...body] = rows;
  return [line(header ?? [], "strong"), rule, ...body.map((row) => line(row, "plain"))];
};

const blocks = (tokens: readonly Token[], width: number, tight = false): MarkdownLine[] => {
  const out: MarkdownLine[] = [];
  const gap = (): void => {
    if (tight) return;
    if (out.length > 0 && out.at(-1)?.length !== 0) out.push([]);
  };
  for (const token of tokens) {
    switch (token.type) {
      case "space":
        break;
      case "heading": {
        const heading = token as Tokens.Heading;
        gap();
        const mark = `${"#".repeat(heading.depth)} `;
        const body = inline(heading.tokens, "heading").map((part) => span(part.text, "heading"));
        out.push(
          ...indent(
            wrapSpans(body, Math.max(1, width - mark.length)),
            span(mark, "heading"),
            span(" ".repeat(mark.length)),
          ),
        );
        break;
      }
      case "code": {
        const code = token as Tokens.Code;
        gap();
        if (code.lang) out.push(cut([span(`╭ ${code.lang}`, "muted")], width));
        for (const text of code.text.split("\n")) {
          out.push(
            cut([span("│ ", "muted"), span(text.replaceAll("\t", "  "), "codeBlock")], width, true),
          );
        }
        break;
      }
      case "blockquote": {
        gap();
        const inner = blocks((token as Tokens.Blockquote).tokens, Math.max(1, width - 2));
        out.push(...indent(inner, span("▎ ", "quote"), span("▎ ", "quote")));
        break;
      }
      case "list": {
        const list = token as Tokens.List;
        gap();
        list.items.forEach((item, index) => {
          const marker = list.ordered ? `${Number(list.start || 1) + index}. ` : "• ";
          const inner = blocks(item.tokens, Math.max(1, width - marker.length), !list.loose);
          out.push(...indent(inner, span(marker, "muted"), span(" ".repeat(marker.length))));
        });
        break;
      }
      case "table":
        gap();
        out.push(...table(token as Tokens.Table, width));
        break;
      case "hr":
        gap();
        out.push([span("─".repeat(Math.min(width, 40)), "muted")]);
        break;
      default: {
        const nested = (token as { tokens?: Token[] }).tokens;
        const text = (token as { text?: string }).text ?? (token as { raw: string }).raw;
        const spans = nested === undefined ? [span(text)] : inline(nested);
        if (length(spans) === 0) break;
        if (token.type !== "text" || out.length === 0) gap();
        out.push(...wrapSpans(spans, width));
      }
    }
  }
  return out;
};

/**
 * Renders markdown into styled terminal lines no wider than `width` (REQ-TUI-13). Control sequences
 * are removed first; incomplete markdown (an unclosed fence or emphasis while streaming) renders as is.
 */
export const markdownLines = (source: string, width: number): MarkdownLine[] => {
  const columns = Math.max(1, Math.floor(width));
  const lines = blocks(Lexer.lex(sanitize(source)), columns);
  return lines.map((line) => cut(line, columns));
};
