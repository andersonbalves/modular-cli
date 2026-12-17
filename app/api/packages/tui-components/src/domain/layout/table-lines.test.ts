import { describe, expect, test } from "vitest";
import { tableLines } from "./table-lines.js";
import { treeLines } from "./tree-lines.js";

const columns = [
  { key: "name", header: "Nome" },
  { key: "status", header: "Status" },
] as const;

describe("table lines", () => {
  test("aligns columns when everything fits", () => {
    const { header, rule, rows } = tableLines(
      columns,
      [
        { name: "alpha", status: "ok" },
        { name: "b", status: 3 },
      ],
      80,
    );
    expect(header).toBe("Nome   Status");
    expect(rule).toBe("─────  ──────");
    expect(rows).toEqual(["alpha  ok", "b      3"]);
  });

  test("null, undefined and booleans render as text", () => {
    expect(
      tableLines(
        columns,
        [
          { name: null, status: true },
          { name: undefined, status: false },
        ],
        80,
      ).rows,
    ).toEqual(["      true", "      false"]);
  });

  test("truncates with an ellipsis when narrow", () => {
    const { rows } = tableLines(
      columns,
      [{ name: "a-very-long-name-indeed", status: "running" }],
      20,
    );
    expect(rows[0]).toContain("…");
    expect([...(rows[0] ?? "")].length).toBeLessThanOrEqual(20);
  });

  test("an explicit column width is the wanted width", () => {
    const { header } = tableLines(
      [
        { key: "a", header: "A", width: 6 },
        { key: "b", header: "B" },
      ],
      [{ a: "x", b: "y" }],
      80,
    );
    expect(header).toBe("A       B");
  });
});

describe("tree lines", () => {
  test("connectors and indentation", () => {
    const lines = treeLines([
      { label: "raiz", children: [{ label: "a", children: [{ label: "a1" }] }, { label: "b" }] },
      { label: "outra" },
    ]).map((line) => line.text);
    expect(lines).toEqual(["├─ raiz", "│  ├─ a", "│  │  └─ a1", "│  └─ b", "└─ outra"]);
  });

  test("empty", () => {
    expect(treeLines([])).toEqual([]);
  });
});
