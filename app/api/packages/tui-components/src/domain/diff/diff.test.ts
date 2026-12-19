import { describe, expect, test } from "vitest";
import { diffHunks } from "./diff.js";

const file = (changed?: { at: number; to: string }, count = 100): string =>
  `${Array.from({ length: count }, (_, i) => (changed?.at === i + 1 ? changed.to : `linha ${i + 1}`)).join("\n")}\n`;

describe("REQ-TUI-14 diffHunks", () => {
  test("a one-line edit in a 100-line file: one hunk with 3 lines of context each side", () => {
    const diff = diffHunks("a.ts", file(), file({ at: 50, to: "nova" }), 3);
    expect(diff.isNew).toBe(false);
    expect(diff.hunks).toHaveLength(1);
    const [hunk] = diff.hunks;
    expect(
      hunk?.lines.map((line) => [line.kind, line.oldNumber, line.newNumber, line.text]),
    ).toEqual([
      ["context", 47, 47, "linha 47"],
      ["context", 48, 48, "linha 48"],
      ["context", 49, 49, "linha 49"],
      ["removed", 50, undefined, "linha 50"],
      ["added", undefined, 50, "nova"],
      ["context", 51, 51, "linha 51"],
      ["context", 52, 52, "linha 52"],
      ["context", 53, 53, "linha 53"],
    ]);
  });

  test("the context size is configurable", () => {
    const diff = diffHunks("a.ts", file(), file({ at: 50, to: "nova" }), 1);
    expect(diff.hunks[0]?.lines).toHaveLength(4);
  });

  test("an absent old text is a new file: every line added", () => {
    const diff = diffHunks("novo.ts", undefined, "a\nb\n");
    expect(diff.isNew).toBe(true);
    expect(diff.hunks[0]?.lines.map((line) => [line.kind, line.newNumber, line.text])).toEqual([
      ["added", 1, "a"],
      ["added", 2, "b"],
    ]);
  });

  test("identical texts have no hunks", () => {
    expect(diffHunks("a.ts", "x\n", "x\n").hunks).toEqual([]);
  });

  test("a missing final newline does not add a marker line", () => {
    const diff = diffHunks("a.ts", "a", "b");
    expect(diff.hunks[0]?.lines.map((line) => line.text)).toEqual(["a", "b"]);
  });
});
