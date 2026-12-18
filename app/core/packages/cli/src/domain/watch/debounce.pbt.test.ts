import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { QUIET_MS, restartsFor } from "./debounce.js";

const gaps = (max: number) =>
  fc.array(fc.integer({ min: 0, max }), { minLength: 1, maxLength: 40 });

const timed = (deltas: readonly number[]) => {
  let at = 0;
  return deltas.map((delta, index) => ({ path: `p${index}`, at: (at += delta) }));
};

describe("REQ-WATCH-03 debounce properties", () => {
  test("changes spaced inside the window cause exactly one restart, with the first path", () => {
    fc.assert(
      fc.property(gaps(QUIET_MS - 1), (deltas) => {
        const restarts = restartsFor(timed(deltas));
        expect(restarts).toHaveLength(1);
        expect(restarts[0]?.firstPath).toBe("p0");
      }),
    );
  });

  test("how the spacing inside the window varies does not change the decision", () => {
    fc.assert(
      fc.property(gaps(QUIET_MS - 1), gaps(QUIET_MS - 1), (a, b) => {
        const size = Math.min(a.length, b.length);
        const first = restartsFor(timed(a.slice(0, size)))[0]?.firstPath;
        const second = restartsFor(timed(b.slice(0, size)))[0]?.firstPath;
        expect(first).toBe(second);
      }),
    );
  });

  test("restarts never outnumber changes and every restart is after its change", () => {
    fc.assert(
      fc.property(gaps(2 * QUIET_MS), (deltas) => {
        const changes = timed(deltas);
        const restarts = restartsFor(changes);
        expect(restarts.length).toBeGreaterThanOrEqual(1);
        expect(restarts.length).toBeLessThanOrEqual(changes.length);
        for (const restart of restarts) {
          const origin = changes.find((c) => c.path === restart.firstPath);
          expect(restart.at).toBeGreaterThanOrEqual((origin?.at ?? 0) + QUIET_MS);
        }
      }),
    );
  });
});
