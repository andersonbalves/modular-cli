import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { decodeFixture } from "./fixture.ts";

describe("REQ-REPLAY-02 fixture decoder", () => {
  test("never throws on arbitrary input", () => {
    fc.assert(
      fc.property(fc.jsonValue(), (value) => {
        expect(["fixture", "invalid"]).toContain(decodeFixture(value).kind);
      }),
    );
  });
});
