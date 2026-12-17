import { cliError } from "@modular-cli/sdk";
import { describe, expect, test } from "vitest";
import { renderFailure, renderSuccess, renderTable, renderWarning } from "./render-human.js";

const table = {
  columns: [
    { key: "a", header: "A" },
    { key: "b", header: "Bee" },
  ],
  rows: [{ a: "long", b: null }],
};

describe("REQ-CMD-06 human rendering", () => {
  test("pads columns to the widest cell and trims the line end", () => {
    expect(renderTable(table)).toBe("A     Bee\n----  ---\nlong");
  });

  test("shows message and table, or the data when there is neither", () => {
    expect(renderSuccess({ message: "m", table, data: null })).toBe(`m\n\n${renderTable(table)}\n`);
    expect(renderSuccess({ data: [1] })).toBe("[\n  1\n]\n");
  });

  test("shows category, message and hint of a failure, and warnings", () => {
    expect(renderFailure(cliError.internal("E", "boom", { hint: "h" }))).toBe(
      "✖ [INTERNAL] boom\n  Dica: h\n",
    );
    expect(renderWarning({ code: "W", message: "m" })).toBe("⚠ [W] m\n");
  });
});
