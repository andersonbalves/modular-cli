import { render } from "ink-testing-library";
import { describe, expect, test } from "vitest";
import { TerminalProvider } from "../providers/TerminalProvider.js";
import { ThemeProvider } from "../providers/ThemeProvider.js";
import { DiffView, type DiffViewProps } from "./DiffView.js";

const show = (props: DiffViewProps, columns = 40): string[] =>
  (
    render(
      <ThemeProvider colorEnabled={false}>
        <TerminalProvider columns={columns}>
          <DiffView {...props} />
        </TerminalProvider>
      </ThemeProvider>,
    ).lastFrame() ?? ""
  ).split("\n");

const old = `${Array.from({ length: 20 }, (_, i) => `l${i + 1}`).join("\n")}\n`;

describe("REQ-TUI-14 DiffView twin", () => {
  test("one-line edit: header, hunk, numbers and +/- marks", () => {
    expect(
      show({ path: "a.ts", oldText: old, newText: old.replace("l10", "X"), context: 1 }),
    ).toEqual(["a.ts", "@@ -9,3 +9,3 @@", " 9   l9", "10 - l10", "10 + X", "11   l11"]);
  });

  test("new file", () => {
    expect(show({ path: "n.ts", newText: "a\nb\n" })).toEqual([
      "n.ts (novo arquivo)",
      "@@ -1,0 +1,2 @@",
      "1 + a",
      "2 + b",
    ]);
  });

  test("a long diff is cut with the hidden count", () => {
    const lines = show({ path: "n.ts", newText: `${"x\n".repeat(30)}`, maxLines: 5 });
    expect(lines).toHaveLength(5);
    expect(lines.at(-1)).toBe("… 28 linhas ocultas");
  });

  test("lines never exceed the width", () => {
    for (const line of show({ path: "n.ts", newText: `${"y".repeat(100)}\n` }, 20)) {
      expect([...line].length).toBeLessThanOrEqual(20);
    }
  });

  test("no changes", () => {
    expect(show({ path: "a.ts", oldText: "x\n", newText: "x\n" })).toEqual([
      "a.ts",
      "sem alterações",
    ]);
  });
});
