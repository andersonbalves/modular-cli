/* oxlint-disable no-control-regex -- the test asserts the absence of terminal control characters */
import { describe, expect, test } from "vitest";
import { renderBlockLines, renderBlocks, styledLineLength } from "./render-blocks.js";
import type { Paint, RenderBlock } from "./render-types.js";

const render = (blocks: readonly RenderBlock[], width = 40): string[] =>
  renderBlocks(blocks, { width }).split("\n");

describe("REQ-PRES-01 one case per kind", () => {
  test("status: symbol, label and text, in the same form as StatusAlert", () => {
    expect(render([{ kind: "status", level: "success", text: "feito" }])).toEqual([
      "✔ Sucesso: feito",
    ]);
    expect(render([{ kind: "status", level: "error", text: "disco cheio" }])).toEqual([
      "✖ Erro: disco cheio",
    ]);
    expect(render([{ kind: "status", level: "warning", text: "x" }])).toEqual(["▲ Aviso: x"]);
    expect(render([{ kind: "status", level: "info", text: "x" }])).toEqual(["ℹ Info: x"]);
  });

  test("status text that does not fit wraps under the text, not under the symbol", () => {
    expect(
      render([{ kind: "status", level: "error", text: "uma mensagem bem longa para quebrar" }], 24),
    ).toEqual(["✖ Erro: uma mensagem bem", "        longa para", "        quebrar"]);
  });

  test("text wraps at the width, in any tone", () => {
    const text = "um texto longo que precisa quebrar em varias linhas para caber";
    expect(render([{ kind: "text", text, tone: "muted" }])).toEqual([
      "um texto longo que precisa quebrar em",
      "varias linhas para caber",
    ]);
    expect(render([{ kind: "text", text: "a\nb" }])).toEqual(["a", "b"]);
  });

  test("table: header, rule and rows, empty cells for null", () => {
    expect(
      render([
        {
          kind: "table",
          columns: [
            { key: "a", header: "Nome" },
            { key: "b", header: "Qtd" },
          ],
          rows: [
            { a: "alpha", b: 1 },
            { a: "beta", b: null },
          ],
        },
      ]),
    ).toEqual(["Nome   Qtd", "─────  ───", "alpha  1", "beta"]);
  });

  test("tree: connectors and indentation", () => {
    expect(
      render([{ kind: "tree", nodes: [{ label: "raiz", children: [{ label: "folha" }] }] }]),
    ).toEqual(["└─ raiz", "   └─ folha"]);
  });

  test("tree: nested levels keep their full indentation and a long label is cut with an ellipsis", () => {
    const lines = render(
      [
        {
          kind: "tree",
          nodes: [
            {
              label: "a",
              children: [{ label: "b", children: [{ label: "uma folha bem comprida" }] }],
            },
            { label: "c" },
          ],
        },
      ],
      16,
    );
    expect(lines).toEqual(["├─ a", "│  └─ b", "│     └─ uma fo…", "└─ c"]);
  });

  test("keyValue: aligned keys", () => {
    expect(
      render([
        {
          kind: "keyValue",
          entries: [
            { key: "id", value: "42" },
            { key: "nome", value: "x" },
          ],
        },
      ]),
    ).toEqual(["id    42", "nome  x"]);
  });

  test("list: bullets, or numbers when ordered, hanging under the item text", () => {
    expect(render([{ kind: "list", items: ["um", "dois"] }])).toEqual(["• um", "• dois"]);
    expect(render([{ kind: "list", items: ["um", "dois"], ordered: true }])).toEqual([
      "1. um",
      "2. dois",
    ]);
    expect(render([{ kind: "list", items: ["aaa bbb ccc"] }], 8)).toEqual([
      "• aaa",
      "  bbb",
      "  ccc",
    ]);
  });

  test("code: indented, spaces kept, wide lines cut at the width", () => {
    expect(render([{ kind: "code", text: "if (x) {\n  y();\n}", language: "ts" }])).toEqual([
      "  if (x) {",
      "    y();",
      "  }",
    ]);
    expect(render([{ kind: "code", text: "abcdefghij" }], 6)).toEqual(["  abcd", "  efgh", "  ij"]);
  });

  test("section: title, then its blocks indented, with a blank line around it", () => {
    expect(
      render([
        { kind: "text", text: "antes" },
        { kind: "section", title: "Seção", blocks: [{ kind: "list", items: ["a"] }] },
        { kind: "text", text: "depois" },
      ]),
    ).toEqual(["antes", "", "Seção", "  • a", "", "depois"]);
  });

  test("nested sections indent further and a narrower width applies inside", () => {
    const nested: RenderBlock = {
      kind: "section",
      title: "A",
      blocks: [{ kind: "section", title: "B", blocks: [{ kind: "text", text: "um dois três" }] }],
    };
    expect(render([nested], 12)).toEqual(["A", "  B", "    um dois", "    três"]);
  });

  test("an empty list of blocks renders nothing", () => {
    expect(renderBlocks([])).toBe("");
  });
});

describe("REQ-PRES-04 width and defaults", () => {
  test("the width defaults to 80", () => {
    const [first] = renderBlocks([{ kind: "text", text: "palavra ".repeat(30) }]).split("\n");
    expect([...(first ?? "")].length).toBeLessThanOrEqual(80);
    expect([...(first ?? "")].length).toBeGreaterThan(70);
  });

  test("no line is wider than the width, even a tiny one", () => {
    const lines = render(
      [
        { kind: "status", level: "info", text: "mensagem" },
        { kind: "section", title: "Titulo longo", blocks: [{ kind: "code", text: "abcdef" }] },
      ],
      3,
    );
    for (const line of lines) expect([...line].length).toBeLessThanOrEqual(3);
  });
});

describe("REQ-PRES-05 sanitization", () => {
  test("escape sequences and controls in any string never reach the output", () => {
    const hostile = "\u001b[2J\u001b]0;title\u0007hello";
    const out = renderBlocks([
      { kind: "text", text: hostile },
      { kind: "status", level: "info", text: hostile },
      { kind: "table", columns: [{ key: "a", header: hostile }], rows: [{ a: hostile }] },
      { kind: "tree", nodes: [{ label: hostile }] },
      { kind: "keyValue", entries: [{ key: hostile, value: hostile }] },
      { kind: "section", title: hostile, blocks: [] },
      { kind: "list", items: [hostile] },
      { kind: "code", text: hostile },
    ]);
    expect(out).toContain("hello");
    expect(out).not.toMatch(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/u);
  });
});

describe("paint", () => {
  test("receives each segment with its semantic token, never a literal color", () => {
    const paint: Paint = (part) =>
      part.token === undefined ? part.text : `<${part.token}>${part.text}</>`;
    const out = renderBlocks([{ kind: "status", level: "error", text: "x" }], { paint });
    expect(out).toBe("<status.error>✖ Erro:</><text.primary> x</>");
  });

  test("renderBlockLines exposes styled lines whose length is the visible width", () => {
    const [line] = renderBlockLines([{ kind: "status", level: "success", text: "ok" }], 40);
    expect(line?.[0]).toEqual({ text: "✔ Sucesso:", token: "status.success", bold: true });
    expect(styledLineLength(line ?? [])).toBe("✔ Sucesso: ok".length);
  });
});
