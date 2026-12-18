import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { compare } from "./compare.ts";

describe("REQ-REPLAY-01 trace comparison", () => {
  test("any observation matches itself", () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ effect: fc.string(), input: fc.jsonValue() })),
        (effects) => {
          const same = { effects, result: null };
          expect(compare(same, structuredClone(same))).toEqual({ kind: "match" });
        },
      ),
    );
  });
});
