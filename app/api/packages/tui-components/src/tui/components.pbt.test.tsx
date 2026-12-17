import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { DataTable } from "./data-display/data-display.js";
import { renderToString } from "./runtime/render-to-string.js";

const lines = (text: string): string[] => text.split("\n");
const visibleLength = (line: string): number => [...line].length;

describe("REQ-TUI-05 data display components", () => {
  test("property: no rendered table line exceeds the terminal width", () => {
    const cell = fc.oneof(
      fc.string({ unit: "grapheme-ascii", maxLength: 30 }),
      fc.integer(),
      fc.boolean(),
    );
    fc.assert(
      fc.property(
        fc.array(fc.record({ a: cell, b: cell, c: cell }), { maxLength: 6 }),
        fc.integer({ min: 12, max: 120 }),
        (rows, width) => {
          const output = renderToString(
            <DataTable
              columns={[
                { key: "a", header: "A" },
                { key: "b", header: "B" },
                { key: "c", header: "C" },
              ]}
              rows={rows}
            />,
            { columns: width, colorEnabled: false },
          );
          for (const line of lines(output)) expect(visibleLength(line)).toBeLessThanOrEqual(width);
        },
      ),
      { numRuns: 60 },
    );
  });
});
