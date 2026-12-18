import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { decodeBlocks } from "./decode-blocks.js";

const looseBlock = fc.letrec((tie) => ({
  block: fc.oneof(
    { depthSize: "small" },
    fc.anything(),
    fc.record(
      {
        kind: fc.constantFrom(
          "status",
          "text",
          "table",
          "tree",
          "keyValue",
          "section",
          "list",
          "code",
          "x",
        ),
        level: fc.constantFrom("success", "error", "other"),
        text: fc.oneof(fc.string(), fc.integer()),
        title: fc.string(),
        tone: fc.constantFrom("primary", "muted", "bad"),
        ordered: fc.boolean(),
        items: fc.array(fc.oneof(fc.string(), fc.integer())),
        entries: fc.array(
          fc.record({ key: fc.string(), value: fc.string() }, { requiredKeys: [] }),
        ),
        columns: fc.array(
          fc.record({ key: fc.string(), header: fc.string() }, { requiredKeys: [] }),
        ),
        rows: fc.array(fc.dictionary(fc.string(), fc.anything())),
        nodes: fc.array(fc.record({ label: fc.string() }, { requiredKeys: [] })),
        blocks: fc.array(tie("block"), { maxLength: 3 }),
      },
      { requiredKeys: [] },
    ),
  ),
})).block;

describe("REQ-PRES-03 decodeBlocks properties", () => {
  test("never throws on any input", () => {
    fc.assert(
      fc.property(fc.oneof(fc.anything(), fc.array(looseBlock, { maxLength: 6 })), (input) => {
        expect(() => decodeBlocks(input, "skills")).not.toThrow();
      }),
      { numRuns: 500 },
    );
  });

  test("a failure is always INTERNAL/INVALID_ADDON_OUTPUT naming the addon; a success is a list of known kinds", () => {
    fc.assert(
      fc.property(fc.array(looseBlock, { maxLength: 6 }), (input) => {
        const outcome = decodeBlocks(input, "skills");
        if (outcome.isErr()) {
          expect(outcome.error.category).toBe("INTERNAL");
          expect(outcome.error.code).toBe("INVALID_ADDON_OUTPUT");
          expect(outcome.error.details?.["addon"]).toBe("skills");
        } else {
          for (const block of outcome.value) {
            expect([
              "status",
              "text",
              "table",
              "tree",
              "keyValue",
              "section",
              "list",
              "code",
            ]).toContain(block.kind);
          }
        }
      }),
      { numRuns: 500 },
    );
  });

  test("decoding is idempotent: a decoded list decodes to itself", () => {
    fc.assert(
      fc.property(fc.array(looseBlock, { maxLength: 6 }), (input) => {
        const first = decodeBlocks(input, "skills");
        fc.pre(first.isOk());
        expect(decodeBlocks(first._unsafeUnwrap(), "skills")._unsafeUnwrap()).toEqual(
          first._unsafeUnwrap(),
        );
      }),
      { numRuns: 300 },
    );
  });
});
