import { describe, expect, test } from "vitest";
import { FIXED_EPOCH, createCounterClock } from "./clock.js";

describe("REQ-TKIT-07 counter clock", () => {
  test("starts at the fixed epoch and advances one millisecond per reading", () => {
    const clock = createCounterClock();
    expect([clock(), clock()]).toEqual([FIXED_EPOCH, FIXED_EPOCH + 1]);
    expect(FIXED_EPOCH).toBe(Date.UTC(2026, 0, 1));
    expect(createCounterClock(5)()).toBe(5);
  });
});
