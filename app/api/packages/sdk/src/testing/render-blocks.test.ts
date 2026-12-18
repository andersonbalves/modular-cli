import { renderBlocks as hostRender } from "@modular-cli/ui-core";
import { describe, expect, test } from "vitest";
import type { Block } from "../domain/presentation/block.js";
import { renderBlocks } from "./render-blocks.js";

const result: readonly Block[] = [
  { kind: "status", level: "success", text: "Skill instalada." },
  {
    kind: "table",
    columns: [
      { key: "name", header: "Nome" },
      { key: "version", header: "Versão" },
    ],
    rows: [
      { name: "alpha", version: "1.0.0" },
      { name: "beta", version: "2.1.0" },
    ],
  },
  { kind: "keyValue", entries: [{ key: "origem", value: "registry" }] },
];

describe("REQ-TKIT-10 rendering helper", () => {
  test("renders a handler result at the given width with the host's rules, without color", () => {
    const text = renderBlocks(result, { width: 60 });
    expect(text).toBe(hostRender(result, { width: 60 }));
    expect(text).toBe(
      [
        "✔ Sucesso: Skill instalada.",
        "Nome   Versão",
        "─────  ──────",
        "alpha  1.0.0",
        "beta   2.1.0",
        "origem  registry",
      ].join("\n"),
    );
  });

  test("the width defaults to 80 and a narrow width keeps every line within it", () => {
    expect(
      renderBlocks([{ kind: "text", text: "palavra ".repeat(30) }]).split("\n")[0]?.length,
    ).toBeLessThanOrEqual(80);
    for (const line of renderBlocks(result, { width: 20 }).split("\n")) {
      expect([...line].length).toBeLessThanOrEqual(20);
    }
  });

  test("sanitizes the strings like the host does", () => {
    expect(renderBlocks([{ kind: "text", text: "\u001b[2J\u001b]0;t\u0007hello" }])).toBe("hello");
  });

  test("an empty result renders nothing", () => {
    expect(renderBlocks([])).toBe("");
  });
});
