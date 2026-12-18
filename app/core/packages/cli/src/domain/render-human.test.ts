import { cliError } from "@modular-cli/sdk";
import { describe, expect, test } from "vitest";
import { createAnsiPaint } from "./ansi-paint.js";
import { PLAIN_PRESENTATION, renderFailure, renderSuccess, renderWarning } from "./render-human.js";

const blocks = [
  { kind: "status", level: "success", text: "Feito" },
  { kind: "table", columns: [{ key: "a", header: "A" }], rows: [{ a: "um" }] },
] as const;

describe("REQ-CMD-06 human rendering", () => {
  test("blocks are rendered in order with a trailing newline", () => {
    expect(renderSuccess({ data: null, blocks }, PLAIN_PRESENTATION)).toBe(
      "✔ Sucesso: Feito\nA\n──\num\n",
    );
  });

  test("without blocks the data is indented JSON (REQ-PRES-02)", () => {
    expect(renderSuccess({ data: [1] }, PLAIN_PRESENTATION)).toBe("[\n  1\n]\n");
  });

  test("empty blocks write nothing", () => {
    expect(renderSuccess({ data: 1, blocks: [] }, PLAIN_PRESENTATION)).toBe("");
  });

  test("no line is wider than the presentation width (REQ-PRES-04)", () => {
    const text = renderSuccess(
      { data: null, blocks: [{ kind: "text", text: "palavra ".repeat(30) }] },
      { ...PLAIN_PRESENTATION, width: 20 },
    );
    for (const line of text.split("\n")) expect(line.length).toBeLessThanOrEqual(20);
  });

  test("escape sequences from the addon never reach the terminal (REQ-PRES-05)", () => {
    const text = renderSuccess(
      { data: null, blocks: [{ kind: "text", text: "\u001b[2J\u001b]0;t\u0007oi" }] },
      PLAIN_PRESENTATION,
    );
    expect(text).toBe("oi\n");
  });

  test("color comes only from the paint, so a plain presentation has none (REQ-PRES-04)", () => {
    const colored = renderSuccess(
      { data: null, blocks: [blocks[0]] },
      { width: 80, paint: createAnsiPaint("dark", true) },
    );
    expect(colored).toContain("\u001b[");
    expect(renderSuccess({ data: null, blocks: [blocks[0]] }, PLAIN_PRESENTATION)).not.toContain(
      "\u001b",
    );
  });

  test("shows category, message and hint of a failure, and warnings", () => {
    expect(renderFailure(cliError.internal("E", "boom", { hint: "h" }))).toBe(
      "✖ [INTERNAL] boom\n  Dica: h\n",
    );
    expect(renderWarning({ code: "W", message: "m" })).toBe("⚠ [W] m\n");
  });
});
