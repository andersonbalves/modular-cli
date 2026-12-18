import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { decodeConfig } from "./decode-config.js";

const FILE = "/h/config.yaml";

describe("REQ-HOME-03 decodeConfig", () => {
  test("never throws on arbitrary text (property)", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.string({ unit: "binary" })), (text) => {
        const decoded = decodeConfig(text, FILE);
        expect(typeof decoded.settings.theme).toBe("string");
      }),
    );
  });
});
