import fc from "fast-check";
import { describe, test } from "vitest";
import { frameHeader } from "./frame-header.js";

describe("REQ-TUI-19 frameHeader width", () => {
  test("never exceeds the terminal width", () => {
    fc.assert(
      fc.property(
        fc.string({ minLength: 1, maxLength: 20 }),
        fc.array(fc.string({ maxLength: 12 }), { maxLength: 5 }),
        fc.integer({ min: 1, max: 120 }),
        (id, path, columns) => frameHeader(id, path, columns).length <= columns,
      ),
    );
  });
});
