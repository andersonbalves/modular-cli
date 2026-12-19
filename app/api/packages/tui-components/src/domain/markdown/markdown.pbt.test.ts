import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { markdownLines } from "./markdown.js";

const fragment = fc.constantFrom(
  "# ",
  "## ",
  "> ",
  "- ",
  "1. ",
  "```",
  "```ts\n",
  "`",
  "*",
  "**",
  "_",
  "[a](http://x.dev/y)",
  "|a|b|\n|-|-|\n|1|2|",
  "\n",
  "\n\n",
  " ",
  "palavra",
  "uma-palavra-muito-longa-sem-espacos-nenhuns",
  "ção",
  "---",
  "\t",
);

describe("REQ-TUI-13 markdownLines (property)", () => {
  test("no line is wider than the width, for any markdown and width", () => {
    fc.assert(
      fc.property(
        fc.array(fragment, { maxLength: 30 }),
        fc.integer({ min: 1, max: 60 }),
        (parts, width) => {
          for (const line of markdownLines(parts.join(""), width)) {
            expect(
              line.reduce((total, part) => total + [...part.text].length, 0),
            ).toBeLessThanOrEqual(width);
          }
        },
      ),
    );
  });

  test("never throws on arbitrary text", () => {
    fc.assert(
      fc.property(
        fc.string({ maxLength: 200 }),
        fc.integer({ min: 1, max: 40 }),
        (source, width) => {
          expect(() => markdownLines(source, width)).not.toThrow();
        },
      ),
    );
  });
});
