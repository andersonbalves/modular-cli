/* oxlint-disable no-control-regex -- the test asserts the absence of terminal control characters */
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { renderBlockLines } from "./render-blocks.js";
import type { RenderBlock } from "./render-types.js";

const text = fc.oneof(
  fc.string({ maxLength: 40 }),
  fc.constantFrom("\u001b[31mred\u001b[0m", "palavra ".repeat(12), "日本語のテキスト", "😀 emoji"),
);

const block: fc.Arbitrary<RenderBlock> = fc.letrec<{ block: RenderBlock }>((tie) => ({
  block: fc.oneof(
    { depthSize: "small" },
    fc.record({
      kind: fc.constant("status" as const),
      level: fc.constantFrom("success", "error", "warning", "info"),
      text,
    }),
    fc.record({
      kind: fc.constant("text" as const),
      text,
      tone: fc.constantFrom("primary", "secondary", "muted"),
    }),
    fc.record({
      kind: fc.constant("table" as const),
      columns: fc.constant([
        { key: "a", header: "Coluna A" },
        { key: "b", header: "B", width: 6 },
      ]),
      rows: fc.array(fc.record({ a: text, b: fc.oneof(text, fc.integer(), fc.constant(null)) }), {
        maxLength: 4,
      }),
    }),
    fc.record({
      kind: fc.constant("tree" as const),
      nodes: fc.array(
        fc.record({
          label: text,
          children: fc.array(fc.record({ label: text }), { maxLength: 2 }),
        }),
        { maxLength: 3 },
      ),
    }),
    fc.record({
      kind: fc.constant("keyValue" as const),
      entries: fc.array(fc.record({ key: text, value: text }), { maxLength: 4 }),
    }),
    fc.record({
      kind: fc.constant("list" as const),
      items: fc.array(text, { maxLength: 4 }),
      ordered: fc.boolean(),
    }),
    fc.record({ kind: fc.constant("code" as const), text }),
    fc.record({
      kind: fc.constant("section" as const),
      title: text,
      blocks: fc.array(tie("block"), { maxLength: 3 }),
    }),
  ),
})).block;

describe("REQ-PRES-04 renderBlocks properties", () => {
  test("no line is wider than the width, for any blocks, nesting and width", () => {
    fc.assert(
      fc.property(
        fc.array(block, { maxLength: 5 }),
        fc.integer({ min: 1, max: 120 }),
        (blocks, width) => {
          for (const line of renderBlockLines(blocks, width)) {
            const visible = line.map((part) => part.text).join("");
            expect([...visible].length).toBeLessThanOrEqual(width);
          }
        },
      ),
      { numRuns: 500 },
    );
  });

  test("the output never holds ESC or another forbidden control character", () => {
    fc.assert(
      fc.property(
        fc.array(block, { maxLength: 5 }),
        fc.integer({ min: 1, max: 120 }),
        (blocks, width) => {
          const out = renderBlockLines(blocks, width)
            .map((line) => line.map((part) => part.text).join(""))
            .join("\n");
          expect(out).not.toMatch(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/u);
        },
      ),
      { numRuns: 300 },
    );
  });
});
