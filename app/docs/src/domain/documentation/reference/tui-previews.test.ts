import { describe, expect, it } from "vitest";
import { decodeTuiPreviews, visualSymbols } from "./tui-previews";

const table = { symbol: "DataTable", label: "Sem dados", frame: "Addon", source: "h(DataTable)" };
const all = [...visualSymbols.map((symbol) => ({ ...table, symbol, label: "Padrão" })), table];

describe("TUI preview inventory", () => {
  it("requires every visual component and both table states", () => {
    expect(decodeTuiPreviews(all)).toHaveLength(19);
    expect(() => decodeTuiPreviews(all.slice(0, -1))).toThrow("DataTable");
    expect(() => decodeTuiPreviews(all.filter((item) => item.symbol !== "TextInput"))).toThrow(
      "TextInput",
    );
  });

  it("rejects control sequences and empty frames", () => {
    expect(() =>
      decodeTuiPreviews([{ ...table, frame: "\u001b]52;c;bad\u0007" }, ...all]),
    ).toThrow();
    expect(() => decodeTuiPreviews([{ ...table, frame: "   " }, ...all])).toThrow();
  });
});
