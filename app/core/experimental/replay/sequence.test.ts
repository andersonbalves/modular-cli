import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { sequence } from "./sequence.ts";

describe("REQ-REPLAY-01 clock and ID sequences", () => {
  test("equal inputs produce equal sequences, and they end instead of inventing values", () => {
    fc.assert(
      fc.property(fc.array(fc.integer()), (values) => {
        const [a, b] = [sequence(values), sequence(values)];
        const read = (s: typeof a) => Array.from({ length: values.length + 1 }, () => s.next());
        expect(read(a)).toEqual(read(b));
        expect(a.used()).toBe(values.length);
        expect(a.next()).toBeUndefined();
      }),
    );
  });
});
