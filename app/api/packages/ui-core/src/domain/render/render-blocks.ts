import { columnWidths, truncate } from "../layout/column-widths.js";
import { tableLines } from "../layout/table-lines.js";
import { treeLines, type TreeNode } from "../layout/tree-lines.js";
import { STATUS_KINDS } from "../status/status-kinds.js";
import { sanitize } from "../text/sanitize.js";
import { hardWrap, wrapText } from "../text/wrap-text.js";
import type { ThemeToken } from "../theme/tokens.js";
import type { Paint, RenderBlock, Segment, StyledLine } from "./render-types.js";

export const DEFAULT_RENDER_WIDTH = 80;
const INDENT = "  ";
const BULLET = "•";

const TONES: Readonly<Record<"primary" | "secondary" | "muted", ThemeToken>> = {
  primary: "text.primary",
  secondary: "text.secondary",
  muted: "text.muted",
};

const segment = (text: string, token?: ThemeToken, bold?: boolean): Segment => ({
  text,
  ...(token === undefined ? {} : { token }),
  ...(bold === undefined ? {} : { bold }),
});

const plain = (text: string, token?: ThemeToken): StyledLine => [segment(text, token)];

const lengthOf = (line: StyledLine): number =>
  line.reduce((total, part) => total + [...part.text].length, 0);

/** The line cut to `width` code points and stripped of trailing spaces (REQ-PRES-04). */
const clip = (line: StyledLine, width: number): StyledLine => {
  const kept: Segment[] = [];
  let room = Math.max(0, Math.floor(width));
  for (const part of line) {
    if (room === 0) break;
    const letters = [...part.text];
    kept.push(letters.length <= room ? part : { ...part, text: letters.slice(0, room).join("") });
    room -= Math.min(room, letters.length);
  }
  while (kept.length > 0 && kept.at(-1)?.text.trimEnd() === "") kept.pop();
  const last = kept.at(-1);
  if (last !== undefined) kept[kept.length - 1] = { ...last, text: last.text.trimEnd() };
  return kept;
};

const indent = (lines: readonly StyledLine[], by: string): StyledLine[] =>
  lines.map((line) => (line.length === 0 ? line : [segment(by), ...line]));

const clean = (text: string): string => sanitize(text);

const renderStatus = (
  block: Extract<RenderBlock, { kind: "status" }>,
  width: number,
): StyledLine[] => {
  const { symbol, label, token } = STATUS_KINDS[block.level];
  const head = `${symbol} ${label}:`;
  const lines = wrapText(clean(block.text), Math.max(1, width - [...head].length - 1));
  return lines.map((text, index) =>
    index === 0
      ? [segment(head, token, true), segment(` ${text}`, "text.primary")]
      : [segment(`${" ".repeat([...head].length + 1)}${text}`, "text.primary")],
  );
};

const renderTable = (
  block: Extract<RenderBlock, { kind: "table" }>,
  width: number,
): StyledLine[] => {
  const columns = block.columns.map((column) => ({ ...column, header: clean(column.header) }));
  const rows = block.rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).map(([key, value]) => [
        key,
        typeof value === "string" ? clean(value) : value,
      ]),
    ),
  );
  const lines = tableLines(columns, rows, width);
  return [
    [segment(lines.header, "accent", true)],
    [segment(lines.rule, "border")],
    ...lines.rows.map((row) => plain(row, "text.primary")),
  ];
};

/** A label on one line; the connectors that `treeLines` adds keep their spacing. */
const cleanNodes = (nodes: readonly TreeNode[]): TreeNode[] =>
  nodes.map((node) => ({
    label: clean(node.label).replace(/\s+/g, " "),
    ...(node.children === undefined ? {} : { children: cleanNodes(node.children) }),
  }));

/** `text` cut to `width` code points with an ellipsis, leaving its spacing alone. */
const cut = (text: string, width: number): string => {
  const letters = [...text];
  if (letters.length <= width) return text;
  return width <= 0 ? "" : `${letters.slice(0, width - 1).join("")}…`;
};

const renderTree = (block: Extract<RenderBlock, { kind: "tree" }>, width: number): StyledLine[] =>
  treeLines(cleanNodes(block.nodes)).map((line) =>
    plain(cut(line.text, width), line.depth === 0 ? "text.primary" : "text.secondary"),
  );

const renderKeyValue = (
  block: Extract<RenderBlock, { kind: "keyValue" }>,
  width: number,
): StyledLine[] => {
  const entries = block.entries.map((entry) => ({
    key: clean(entry.key),
    value: clean(entry.value),
  }));
  const keyWidth = Math.max(
    0,
    ...entries.map((entry) => [...truncate(entry.key, Infinity)].length),
  );
  const [shown] = columnWidths([keyWidth], Math.max(1, Math.floor(width / 2)));
  const gap = "  ";
  return entries.map((entry) => {
    const key = truncate(entry.key, shown ?? 0);
    const padded = `${key}${" ".repeat(Math.max(0, (shown ?? 0) - [...key].length))}${gap}`;
    return [
      segment(padded, "text.secondary"),
      segment(truncate(entry.value, Math.max(1, width - [...padded].length)), "text.primary"),
    ];
  });
};

const renderList = (block: Extract<RenderBlock, { kind: "list" }>, width: number): StyledLine[] =>
  block.items.flatMap((item, index) => {
    const marker = block.ordered === true ? `${index + 1}.` : BULLET;
    const hang = " ".repeat([...marker].length + 1);
    return wrapText(clean(item), Math.max(1, width - hang.length)).map((text, line) =>
      line === 0
        ? [segment(marker, "text.secondary"), segment(` ${text}`, "text.primary")]
        : [segment(`${hang}${text}`, "text.primary")],
    );
  });

const renderCode = (block: Extract<RenderBlock, { kind: "code" }>, width: number): StyledLine[] =>
  indent(
    hardWrap(clean(block.text), Math.max(1, width - INDENT.length)).map((line) =>
      plain(line, "text.secondary"),
    ),
    INDENT,
  );

const renderOne = (block: RenderBlock, width: number): StyledLine[] => {
  switch (block.kind) {
    case "status":
      return renderStatus(block, width);
    case "text":
      return wrapText(clean(block.text), width).map((text) =>
        plain(text, TONES[block.tone ?? "primary"]),
      );
    case "table":
      return renderTable(block, width);
    case "tree":
      return renderTree(block, width);
    case "keyValue":
      return renderKeyValue(block, width);
    case "list":
      return renderList(block, width);
    case "code":
      return renderCode(block, width);
    case "section":
      return [
        [segment(truncate(clean(block.title), width), "accent", true)],
        ...indent(renderAll(block.blocks, Math.max(1, width - INDENT.length)), INDENT),
      ];
  }
};

/** One blank line around a section, none between other adjacent blocks. */
const renderAll = (blocks: readonly RenderBlock[], width: number): StyledLine[] =>
  blocks.flatMap((block, index) => {
    const previous = blocks[index - 1];
    const gap = index > 0 && (block.kind === "section" || previous?.kind === "section");
    return [...(gap ? [[] as StyledLine] : []), ...renderOne(block, width)];
  });

/**
 * Blocks as styled lines, none wider than `width` (default 80), with every string sanitized (REQ-PRES-04,
 * REQ-PRES-05). Pure: the caller decides the width, and colors come later from `Paint`.
 */
export const renderBlockLines = (
  blocks: readonly RenderBlock[],
  width: number = DEFAULT_RENDER_WIDTH,
): StyledLine[] => renderAll(blocks, width).map((line) => clip(line, width));

const plainPaint: Paint = (part) => part.text;

/** Blocks as text, lines joined by newline, no trailing newline. */
export const renderBlocks = (
  blocks: readonly RenderBlock[],
  options: { readonly width?: number; readonly paint?: Paint } = {},
): string => {
  const paint = options.paint ?? plainPaint;
  return renderBlockLines(blocks, options.width)
    .map((line) => line.map(paint).join(""))
    .join("\n");
};

export const styledLineLength = lengthOf;
