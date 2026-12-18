import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { isReservedKey } from "@modular-cli/ui-core";
import { resolveBindings } from "./resolve-bindings.js";

describe("REQ-TUI-04 reserved keys", () => {
  test("property: accepted and conflicts partition the request", () => {
    fc.assert(
      fc.property(
        fc.array(fc.oneof(fc.string(), fc.constantFrom("ctrl+c", "esc", "?"))),
        (keys) => {
          const { accepted, conflicts } = resolveBindings("a", keys);
          expect(accepted.length + conflicts.length).toBe(keys.length);
          expect(accepted.some(isReservedKey)).toBe(false);
        },
      ),
    );
  });
});
