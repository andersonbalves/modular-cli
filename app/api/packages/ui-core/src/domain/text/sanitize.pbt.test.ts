/* oxlint-disable no-control-regex -- the property asserts the absence of terminal control characters */
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { sanitize } from "./sanitize.js";

const FORBIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/u;

// Strings dense in the characters that matter: controls, ESC introducers and sequence bodies.
const hostile = fc
  .array(
    fc.oneof(
      fc.constantFrom("\u001b", "\u0007", "\u009b", "\u009d", "\u009c", "[", "]", "\\", "P", "_"),
      fc.integer({ min: 0, max: 0x9f }).map((code) => String.fromCodePoint(code)),
      fc.string({ maxLength: 4 }),
    ),
    { maxLength: 40 },
  )
  .map((parts) => parts.join(""));

describe("REQ-PRES-05 sanitize properties", () => {
  test("idempotent", () => {
    fc.assert(
      fc.property(hostile, (text) => {
        const once = sanitize(text);
        expect(sanitize(once)).toBe(once);
      }),
      { numRuns: 500 },
    );
  });

  test("the output holds no ESC and no forbidden control", () => {
    fc.assert(
      fc.property(hostile, (text) => {
        expect(FORBIDDEN.test(sanitize(text))).toBe(false);
      }),
      { numRuns: 500 },
    );
  });

  test("text without controls is returned unchanged", () => {
    fc.assert(
      fc.property(fc.string({ unit: "grapheme" }), (text) => {
        fc.pre(!FORBIDDEN.test(text));
        expect(sanitize(text)).toBe(text);
      }),
    );
  });
});
