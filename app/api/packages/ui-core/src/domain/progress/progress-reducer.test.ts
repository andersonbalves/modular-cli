import { describe, expect, test } from "vitest";
import { initialProgress, reduceProgress } from "./progress-reducer.js";

describe("REQ-PRES-08 progress reducer", () => {
  test("starts at zero, active, with a valid total kept and an invalid one dropped", () => {
    expect(initialProgress(10, "a")).toEqual({ value: 0, total: 10, label: "a", status: "active" });
    expect(initialProgress(0, "a").total).toBeUndefined();
    expect(initialProgress(2.5).total).toBeUndefined();
    expect(initialProgress(Number.NaN).total).toBeUndefined();
  });

  test("advance is clamped to the total: 5 advances on a total of 3 give 3", () => {
    let state = initialProgress(3);
    for (let step = 0; step < 5; step += 1) state = reduceProgress(state, { type: "advance" });
    expect(state.value).toBe(3);
  });

  test("advance never decreases and ignores a non-finite step", () => {
    const state = initialProgress(10);
    expect(reduceProgress(state, { type: "advance", by: -4 }).value).toBe(0);
    expect(reduceProgress(state, { type: "advance", by: Number.NaN }).value).toBe(0);
    expect(reduceProgress(state, { type: "advance", by: 4 }).value).toBe(4);
  });

  test("set moves forward, clamps, never goes back, and may change the label", () => {
    const at5 = reduceProgress(initialProgress(10, "a"), { type: "set", value: 5 });
    expect(at5.value).toBe(5);
    expect(reduceProgress(at5, { type: "set", value: 2 }).value).toBe(5);
    expect(reduceProgress(at5, { type: "set", value: 99 }).value).toBe(10);
    expect(reduceProgress(at5, { type: "set", value: 7, label: "b" })).toMatchObject({
      value: 7,
      label: "b",
    });
    expect(reduceProgress(at5, { type: "set", value: Number.NaN }).value).toBe(5);
  });

  test("an indeterminate progress counts steps without an upper bound", () => {
    const state = reduceProgress(initialProgress(undefined), { type: "advance", by: 3 });
    expect(state.value).toBe(3);
  });

  test("done completes a determinate progress, fail keeps the value", () => {
    const half = reduceProgress(initialProgress(10), { type: "advance", by: 5 });
    expect(reduceProgress(half, { type: "done" })).toMatchObject({ value: 10, status: "done" });
    expect(reduceProgress(half, { type: "fail" })).toMatchObject({ value: 5, status: "failed" });
  });

  test("a finished handle ignores every further event", () => {
    const done = reduceProgress(initialProgress(10), { type: "done" });
    for (const event of [
      { type: "advance" },
      { type: "set", value: 1, label: "x" },
      { type: "fail" },
      { type: "done" },
    ] as const) {
      expect(reduceProgress(done, event)).toEqual(done);
    }
  });
});
