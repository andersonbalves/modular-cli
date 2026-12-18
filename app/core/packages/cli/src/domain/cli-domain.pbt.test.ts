import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { createAnsiPaint } from "./ansi-paint.js";
import { renderSuccess } from "./render-human.js";

const ESC = String.fromCharCode(27);
const visibleLength = (line: string): number =>
  [...line.replaceAll(new RegExp(`${ESC}\\[[0-9;]*m`, "gu"), "")].length;

describe("REQ-PRES-04 host rendering", () => {
  test("no rendered line is wider than the width, colored or not", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 12, max: 100 }),
        fc.boolean(),
        fc.array(fc.string({ maxLength: 40 }), { minLength: 1, maxLength: 6 }),
        (width, color, cells) => {
          const text = renderSuccess(
            {
              data: null,
              blocks: [
                {
                  kind: "table",
                  columns: [{ key: "c", header: "H" }],
                  rows: cells.map((c) => ({ c })),
                },
                { kind: "text", text: cells.join(" ") },
              ],
            },
            { width, paint: createAnsiPaint("dark", color) },
          );
          for (const line of text.split("\n"))
            expect(visibleLength(line)).toBeLessThanOrEqual(width);
        },
      ),
    );
  });

  test("a plain paint never emits an escape", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 60 }), (text) => {
        const out = renderSuccess(
          { data: null, blocks: [{ kind: "status", level: "error", text }] },
          { width: 40, paint: createAnsiPaint("dark", false) },
        );
        expect(out).not.toContain(ESC);
      }),
    );
  });
});
