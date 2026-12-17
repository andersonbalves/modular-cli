import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { renderTable } from "./render-human.js";

describe("REQ-CMD-06 human output", () => {
  test("a table row is never wider than its widest cell plus separators", () => {
    fc.assert(
      fc.property(
        fc.array(fc.string({ maxLength: 8 }), { minLength: 1, maxLength: 5 }),
        (cells) => {
          const text = renderTable({
            columns: [{ key: "c", header: "H" }],
            rows: cells.map((c) => ({ c })),
          });
          const widest = Math.max(1, ...cells.map((c) => c.length));
          for (const line of text.split("\n")) expect(line.length).toBeLessThanOrEqual(widest);
        },
      ),
    );
  });
});
