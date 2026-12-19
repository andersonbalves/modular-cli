import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { diffHunks, type FileDiff } from "./diff.js";

/** Rebuilds the new text by walking the old lines and applying the hunks. */
const apply = (oldText: string, diff: FileDiff): string => {
  const oldLines = oldText === "" ? [] : oldText.replace(/\n$/, "").split("\n");
  const out: string[] = [];
  let cursor = 0;
  for (const hunk of diff.hunks) {
    // jsdiff's `oldStart` of a hunk with no old lines is ambiguous, so anchor on the first old line instead.
    const anchor = hunk.lines.find((line) => line.oldNumber !== undefined)?.oldNumber;
    const start = anchor === undefined ? oldLines.length : anchor - 1;
    out.push(...oldLines.slice(cursor, start));
    cursor = start;
    for (const line of hunk.lines) {
      if (line.kind === "added") out.push(line.text);
      else cursor += 1;
      if (line.kind === "context") out.push(line.text);
    }
  }
  out.push(...oldLines.slice(cursor));
  return out.length === 0 ? "" : `${out.join("\n")}\n`;
};

const text = fc
  .array(fc.constantFrom("a", "b", "c", "d", ""), { maxLength: 12 })
  .map((lines) => (lines.length === 0 ? "" : `${lines.join("\n")}\n`));

describe("REQ-TUI-14 diffHunks (property)", () => {
  test("applying the hunks to the old text yields the new text", () => {
    fc.assert(
      fc.property(text, text, fc.integer({ min: 1, max: 4 }), (before, after, context) => {
        expect(apply(before, diffHunks("f", before, after, context))).toBe(after);
      }),
    );
  });
});
