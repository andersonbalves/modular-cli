import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { DataTable } from "./data-display/data-display.js";
import { ProgressBar } from "./progress/ProgressBar.js";
import { TaskList } from "./progress/TaskList.js";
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

  test("REQ-TUI-08 property: no progress bar line exceeds the terminal width", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -20, max: 500 }),
        fc.option(fc.integer({ min: 1, max: 400 }), { nil: undefined }),
        fc.string({ unit: "grapheme-ascii", maxLength: 40 }),
        fc.integer({ min: 12, max: 120 }),
        (value, total, label, width) => {
          const output = renderToString(
            <ProgressBar value={value} label={label} {...(total === undefined ? {} : { total })} />,
            { columns: width, colorEnabled: false },
          );
          for (const line of lines(output)) expect(visibleLength(line)).toBeLessThanOrEqual(width);
        },
      ),
      { numRuns: 80 },
    );
  });

  test("REQ-TUI-09 property: no task list line exceeds the terminal width", () => {
    const status = fc.constantFrom("pending", "running", "done", "failed", "skipped" as const);
    fc.assert(
      fc.property(
        fc.array(
          fc.record({ text: fc.string({ unit: "grapheme-ascii", maxLength: 60 }), status }),
          { maxLength: 6 },
        ),
        fc.integer({ min: 4, max: 120 }),
        (items, width) => {
          const output = renderToString(<TaskList items={items} />, {
            columns: width,
            colorEnabled: false,
          });
          for (const line of lines(output)) expect(visibleLength(line)).toBeLessThanOrEqual(width);
        },
      ),
      { numRuns: 60 },
    );
  });
});
