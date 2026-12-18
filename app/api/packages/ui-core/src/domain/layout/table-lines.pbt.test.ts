import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { tableLines } from "./table-lines.js";

const columns = [
  { key: "name", header: "Nome" },
  { key: "status", header: "Status" },
] as const;

describe("table lines", () => {
  test("property: no line exceeds the width", () => {
    const cell = fc.oneof(
      fc.string({ maxLength: 40 }),
      fc.integer(),
      fc.boolean(),
      fc.constant(null),
      fc.constant(undefined),
    );
    fc.assert(
      fc.property(
        fc.array(fc.record({ name: cell, status: cell }), { maxLength: 8 }),
        fc.integer({ min: 12, max: 160 }),
        (rows, width) => {
          const lines = tableLines(columns, rows, width);
          for (const line of [lines.header, lines.rule, ...lines.rows]) {
            expect([...line].length).toBeLessThanOrEqual(width);
          }
        },
      ),
    );
  });
});
