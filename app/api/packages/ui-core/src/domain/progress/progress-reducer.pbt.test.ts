import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { initialProgress, reduceProgress, type ProgressEvent } from "./progress-reducer.js";

const number = fc.oneof(
  fc.integer({ min: -50, max: 200 }),
  fc.double({ noDefaultInfinity: false }),
);
const event: fc.Arbitrary<ProgressEvent> = fc.oneof(
  fc
    .record({ type: fc.constant("advance" as const), by: fc.option(number, { nil: undefined }) })
    .map(({ by }) =>
      by === undefined ? { type: "advance" as const } : { type: "advance" as const, by },
    ),
  fc.record({ type: fc.constant("set" as const), value: number }),
  fc.constant({ type: "done" as const }),
  fc.constant({ type: "fail" as const }),
);

describe("REQ-PRES-08 progress reducer properties", () => {
  test("the value stays within [0, total] and never decreases", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 100 }),
        fc.array(event, { maxLength: 40 }),
        (total, events) => {
          let state = initialProgress(total);
          for (const next of events) {
            const after = reduceProgress(state, next);
            expect(after.value).toBeGreaterThanOrEqual(state.value);
            expect(after.value).toBeGreaterThanOrEqual(0);
            expect(after.value).toBeLessThanOrEqual(total);
            state = after;
          }
        },
      ),
      { numRuns: 500 },
    );
  });

  test("a finished handle never changes", () => {
    fc.assert(
      fc.property(
        fc.array(event, { maxLength: 30 }),
        fc.array(event, { maxLength: 10 }),
        (before, after) => {
          const finished = reduceProgress(before.reduce(reduceProgress, initialProgress(10)), {
            type: "done",
          });
          expect(after.reduce(reduceProgress, finished)).toEqual(finished);
        },
      ),
    );
  });

  test("an indeterminate value is a finite non-negative number", () => {
    fc.assert(
      fc.property(fc.array(event, { maxLength: 40 }), (events) => {
        const state = events.reduce(reduceProgress, initialProgress(undefined));
        expect(Number.isFinite(state.value)).toBe(true);
        expect(state.value).toBeGreaterThanOrEqual(0);
      }),
    );
  });
});
