import { afterEach, describe, expect, test } from "vitest";
import { optionalStdin, stdinForRun } from "./stdin.js";

const original = process.stdin.isTTY;
afterEach(() => {
  process.stdin.isTTY = original;
});

describe("simulated stdin (--simulate-tui)", () => {
  test("uses the real stdin on a terminal", () => {
    process.stdin.isTTY = true;
    expect(stdinForRun()).toBeUndefined();
    expect(optionalStdin(undefined)).toEqual({});
  });

  test("stands in with a stream that claims raw mode otherwise", () => {
    process.stdin.isTTY = false;
    const stdin = stdinForRun()!;
    expect(stdin.isTTY).toBe(true);
    expect(() => stdin.setRawMode(true)).not.toThrow();
    expect(optionalStdin(stdin)).toEqual({ stdin });
  });
});
