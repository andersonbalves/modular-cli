import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { summarize, type Sample } from "../../bench/domain/summarize.ts";

const sample = (durationMs: number, extra: Partial<Sample> = {}): Sample => ({
  command: "help",
  addons: 20,
  cache: "warm",
  durationMs,
  failed: false,
  ...extra,
});

describe("REQ-PERF-01 sample aggregation", () => {
  test("the summary does not depend on the sample order", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 10_000 }), { minLength: 1, maxLength: 60 }),
        (durations) => {
          const rows = (values: readonly number[]) => {
            const [row] = summarize(values.map((value) => sample(value)));
            return [row?.medianMs, row?.p95Ms];
          };
          expect(rows([...durations].reverse())).toEqual(rows(durations));
        },
      ),
    );
  });
});
