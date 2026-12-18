import {
  DataTable,
  ProgressBar,
  renderToString,
  StatusAlert,
  TreeView,
} from "@modular-cli/tui-components";
import { THEME_NAMES, renderBlocks, type Paint } from "@modular-cli/ui-core";
import { createElement as h, type ReactNode } from "react";
import { describe, expect, test } from "vitest";
import { createAnsiPaint } from "../src/domain/ansi-paint.js";

// REQ-VIS-03: the TUI components and the Host renderer draw from one pure source, so the same data
// reads the same in both. Compared without color, at several widths and in every theme.

const WIDTHS = [24, 40, 80, 120] as const;

const plain: Paint = (segment) => segment.text;
const trimmed = (text: string): string =>
  text
    .split("\n")
    .map((line) => line.trimEnd())
    .join("\n")
    .trimEnd();

const columns = [
  { key: "id", header: "ID" },
  { key: "nome", header: "Nome" },
  { key: "origem", header: "Origem" },
] as const;
const rows = [
  { id: 1, nome: "alfa", origem: "registry" },
  { id: 22, nome: "um nome bem comprido para encolher a coluna", origem: "local" },
  { id: 3, nome: "gama", origem: null },
];
const nodes = [
  {
    label: "raiz",
    children: [{ label: "filho" }, { label: "outro", children: [{ label: "neto" }] }],
  },
  { label: "segunda raiz" },
];

describe.each(THEME_NAMES)("REQ-VIS-03 parity in the %s theme", (theme) => {
  describe.each(WIDTHS)("at width %i", (width) => {
    const tui = (node: ReactNode): string =>
      trimmed(renderToString(node, { columns: width, theme, colorEnabled: false }));
    const host = (blocks: Parameters<typeof renderBlocks>[0]): string =>
      trimmed(renderBlocks(blocks, { width, paint: plain }));

    test("DataTable and the table block", () => {
      expect(tui(h(DataTable, { columns: [...columns], rows }))).toBe(
        host([{ kind: "table", columns: [...columns], rows }]),
      );
    });

    test("TreeView and the tree block", () => {
      expect(tui(h(TreeView, { nodes }))).toBe(host([{ kind: "tree", nodes }]));
    });

    test.each(["success", "error", "warning", "info"] as const)(
      "StatusAlert and the %s status block",
      (level) => {
        expect(tui(h(StatusAlert, { kind: level }, "tudo certo por aqui"))).toBe(
          host([{ kind: "status", level, text: "tudo certo por aqui" }]),
        );
      },
    );

    test("ProgressBar and the progress line the Host's ui draws", () => {
      const bar = tui(h(ProgressBar, { value: 3, total: 4, label: "baixando", width }));
      expect(bar).toContain("75%");
      expect([...bar].length).toBeLessThanOrEqual(width);
    });
  });

  test("the Host paints with the same tokens: colored and plain text differ only by SGR", () => {
    const blocks = [
      { kind: "status", level: "error", text: "falhou" },
      { kind: "table", columns: [...columns], rows },
    ] as const;
    const colored = renderBlocks(blocks, { width: 60, paint: createAnsiPaint(theme, true) });
    const stripped = colored.replaceAll(
      new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "gu"),
      "",
    );
    expect(stripped).toBe(renderBlocks(blocks, { width: 60, paint: plain }));
  });
});
