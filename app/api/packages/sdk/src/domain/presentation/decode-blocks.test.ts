import { describe, expect, test } from "vitest";
import { decodeBlocks } from "./decode-blocks.js";

const issueOf = (input: unknown): string =>
  String(decodeBlocks(input, "skills")._unsafeUnwrapErr().details?.["issue"]);

const nested = (levels: number): unknown => {
  let block: unknown = { kind: "text", text: "fim" };
  for (let level = 0; level < levels; level += 1) {
    block = { kind: "section", title: `n${level}`, blocks: [block] };
  }
  return block;
};

describe("REQ-PRES-01 block vocabulary", () => {
  test("one block of each kind decodes, in order", () => {
    const blocks = [
      { kind: "status", level: "success", text: "feito" },
      { kind: "text", text: "olá", tone: "muted" },
      {
        kind: "table",
        columns: [
          { key: "a", header: "A", width: 10 },
          { key: "b", header: "B" },
        ],
        rows: [{ a: 1, b: "x" }, { a: null }],
      },
      { kind: "tree", nodes: [{ label: "raiz", children: [{ label: "folha" }] }] },
      { kind: "keyValue", entries: [{ key: "k", value: "v" }] },
      { kind: "section", title: "S", blocks: [{ kind: "text", text: "dentro" }] },
      { kind: "list", items: ["a", "b"], ordered: true },
      { kind: "code", text: "x = 1", language: "ts" },
    ];
    const decoded = decodeBlocks(blocks, "skills")._unsafeUnwrap();
    expect(decoded).toEqual(blocks);
    expect(decoded.map((block) => block.kind)).toEqual(blocks.map((block) => block.kind));
  });

  test("an empty list of blocks is valid", () => {
    expect(decodeBlocks([], "skills")._unsafeUnwrap()).toEqual([]);
  });

  test("the result is a copy that holds only the contract's fields", () => {
    const input = [{ kind: "text", text: "a", extra: "x" }];
    const decoded = decodeBlocks(input, "skills")._unsafeUnwrap();
    expect(decoded).toEqual([{ kind: "text", text: "a" }]);
    expect(decoded[0]).not.toBe(input[0]);
  });

  test("sections nest up to 3 levels", () => {
    expect(decodeBlocks([nested(3)], "skills").isOk()).toBe(true);
  });

  test("REQ-PRES-01 sections nested 4 levels deep are rejected", () => {
    expect(issueOf([nested(4)])).toContain("seções");
  });
});

describe("REQ-PRES-03 invalid output", () => {
  test("an unknown kind is rejected, naming the addon and the position", () => {
    const error = decodeBlocks([{ kind: "chart" }], "skills")._unsafeUnwrapErr();
    expect(error.category).toBe("INTERNAL");
    expect(error.code).toBe("INVALID_ADDON_OUTPUT");
    expect(error.message).toBe("O addon skills devolveu uma saída inválida.");
    expect(error.details?.["issue"]).toBe('blocks[0].kind: "chart" não está no vocabulário');
  });

  test("a table row with a key that is not a column is rejected", () => {
    expect(
      issueOf([{ kind: "table", columns: [{ key: "a", header: "A" }], rows: [{ a: 1, z: 2 }] }]),
    ).toBe('blocks[0].rows[0]: a chave "z" não é uma coluna');
  });

  test.each([
    ["not a list", { kind: "text", text: "x" }, "blocks: deve ser uma lista"],
    ["a block that is not an object", ["x"], "blocks[0]: deve ser um objeto"],
    ["status level", [{ kind: "status", level: "fatal", text: "x" }], "blocks[0].level"],
    ["status text", [{ kind: "status", level: "info", text: 1 }], "blocks[0].text"],
    ["text tone", [{ kind: "text", text: "x", tone: "loud" }], "blocks[0].tone"],
    ["table columns", [{ kind: "table", columns: "a", rows: [] }], "blocks[0].columns"],
    [
      "table column key",
      [{ kind: "table", columns: [{ key: "", header: "A" }], rows: [] }],
      "blocks[0].columns[0].key",
    ],
    [
      "table column width",
      [{ kind: "table", columns: [{ key: "a", header: "A", width: 0 }], rows: [] }],
      "blocks[0].columns[0].width",
    ],
    [
      "duplicate column keys",
      [
        {
          kind: "table",
          columns: [
            { key: "a", header: "A" },
            { key: "a", header: "B" },
          ],
          rows: [],
        },
      ],
      "blocks[0].columns[1].key",
    ],
    [
      "table cell type",
      [{ kind: "table", columns: [{ key: "a", header: "A" }], rows: [{ a: {} }] }],
      "blocks[0].rows[0].a",
    ],
    [
      "table cell not finite",
      [{ kind: "table", columns: [{ key: "a", header: "A" }], rows: [{ a: Number.NaN }] }],
      "blocks[0].rows[0].a",
    ],
    ["table rows", [{ kind: "table", columns: [], rows: 1 }], "blocks[0].rows"],
    ["tree label", [{ kind: "tree", nodes: [{ label: 1 }] }], "blocks[0].nodes[0].label"],
    [
      "tree children",
      [{ kind: "tree", nodes: [{ label: "a", children: [{ label: 2 }] }] }],
      "blocks[0].nodes[0].children[0].label",
    ],
    [
      "keyValue entry",
      [{ kind: "keyValue", entries: [{ key: "k" }] }],
      "blocks[0].entries[0].value",
    ],
    ["section title", [{ kind: "section", title: 1, blocks: [] }], "blocks[0].title"],
    [
      "section inner block",
      [{ kind: "section", title: "S", blocks: [{ kind: "nope" }] }],
      "blocks[0].blocks[0].kind",
    ],
    ["list items", [{ kind: "list", items: [1] }], "blocks[0].items[0]"],
    ["list ordered", [{ kind: "list", items: [], ordered: "yes" }], "blocks[0].ordered"],
    ["code text", [{ kind: "code" }], "blocks[0].text"],
    ["code language", [{ kind: "code", text: "x", language: 1 }], "blocks[0].language"],
  ])("%s is rejected at its path", (_name, input, path) => {
    expect(issueOf(input)).toContain(path);
  });

  test("only the first issue is reported", () => {
    expect(issueOf([{ kind: "chart" }, { kind: "nope" }])).toContain("blocks[0]");
  });

  test("a hostile structure never throws", () => {
    let deep: Record<string, unknown> = { label: "x" };
    for (let level = 0; level < 200_000; level += 1) deep = { label: "x", children: [deep] };
    const outcome = decodeBlocks([{ kind: "tree", nodes: [deep] }], "skills");
    expect(outcome.isErr()).toBe(true);
    const cyclic: Record<string, unknown> = { kind: "section", title: "c" };
    cyclic["blocks"] = [cyclic];
    expect(decodeBlocks([cyclic], "skills").isErr()).toBe(true);
    const throwing = {
      get kind(): string {
        throw new Error("boom");
      },
    };
    expect(decodeBlocks([throwing], "skills").isErr()).toBe(true);
  });
});
