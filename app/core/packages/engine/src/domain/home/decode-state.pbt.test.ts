import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { decodeState } from "./decode-state.js";

const FILE = "/h/state/addons.json";

describe("REQ-HOME-04 decodeState", () => {
  test("never throws on arbitrary input (property)", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json()), (text) => {
        expect(decodeState(text, FILE).entries).toBeTypeOf("object");
      }),
    );
  });
});
