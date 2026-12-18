import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { decodeSecrets } from "./decode-secrets.js";

const FILE = "/h/state/secrets.json";

describe("REQ-HOME-05 decodeSecrets", () => {
  test("never throws on arbitrary input (property)", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.json()), (text) => {
        expect(decodeSecrets(text, FILE).secrets).toBeTypeOf("object");
      }),
    );
  });
});
