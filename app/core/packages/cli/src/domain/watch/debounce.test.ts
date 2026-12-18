import { describe, expect, test } from "vitest";
import { dueAt, initialDebounce, onChange, poll, QUIET_MS, restartsFor } from "./debounce.js";

describe("REQ-WATCH-03 debounce", () => {
  test("nothing pending means nothing due and no restart", () => {
    expect(dueAt(initialDebounce)).toBeUndefined();
    expect(poll(initialDebounce, 10_000)).toEqual({ state: initialDebounce });
  });

  test("a change is due after the quiet window and not before", () => {
    const state = onChange(initialDebounce, "dist/a.js", 1000);
    expect(dueAt(state)).toBe(1000 + QUIET_MS);
    expect(poll(state, 1000 + QUIET_MS - 1).restart).toBeUndefined();
    expect(poll(state, 1000 + QUIET_MS).restart).toEqual({ firstPath: "dist/a.js" });
  });

  test("a restart clears the pending change", () => {
    const state = onChange(initialDebounce, "a", 0);
    expect(poll(state, QUIET_MS).state).toEqual(initialDebounce);
  });

  test("further changes keep the first path and move the deadline", () => {
    let state = onChange(initialDebounce, "first", 0);
    state = onChange(state, "second", 200);
    expect(dueAt(state)).toBe(200 + QUIET_MS);
    expect(poll(state, 200 + QUIET_MS).restart).toEqual({ firstPath: "first" });
  });

  test("a burst of 30 writes within 200 ms restarts once", () => {
    const burst = Array.from({ length: 30 }, (_, i) => ({ path: `f${i}`, at: i * 6 }));
    expect(restartsFor(burst)).toEqual([{ firstPath: "f0", at: 29 * 6 + QUIET_MS }]);
  });

  test("two bursts separated by more than the window restart twice", () => {
    const changes = [
      { path: "a", at: 0 },
      { path: "b", at: 1000 },
    ];
    expect(restartsFor(changes).map((r) => r.firstPath)).toEqual(["a", "b"]);
  });

  test("a gap of exactly the window ends the burst", () => {
    const changes = [
      { path: "a", at: 0 },
      { path: "b", at: QUIET_MS },
    ];
    expect(restartsFor(changes)).toHaveLength(2);
  });

  test("no changes cause no restart", () => {
    expect(restartsFor([])).toEqual([]);
  });
});
