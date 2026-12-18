import { describe, expect, test } from "vitest";
import {
  SPINNER_FRAMES,
  SPINNER_INTERVAL_MS,
  STATUS_KINDS,
  STATUS_LEVELS,
  statusLine,
} from "./status-kinds.js";

describe("REQ-VIS-03 status kinds", () => {
  test("lists each level with its symbol, label and token", () => {
    expect(STATUS_LEVELS).toEqual(["success", "error", "warning", "info"]);
    expect(STATUS_KINDS).toEqual({
      success: { token: "status.success", symbol: "✔", label: "Sucesso" },
      error: { token: "status.error", symbol: "✖", label: "Erro" },
      warning: { token: "status.warning", symbol: "▲", label: "Aviso" },
      info: { token: "status.info", symbol: "ℹ", label: "Info" },
    });
  });

  test("every level is identifiable without color: symbols and labels are distinct", () => {
    const kinds = STATUS_LEVELS.map((level) => STATUS_KINDS[level]);
    expect(new Set(kinds.map((kind) => kind.symbol)).size).toBe(kinds.length);
    expect(new Set(kinds.map((kind) => kind.label)).size).toBe(kinds.length);
  });

  test("statusLine is symbol, label and text", () => {
    expect(statusLine("error", "disco cheio")).toBe("✖ Erro: disco cheio");
    expect(statusLine("success", "")).toBe("✔ Sucesso:");
  });
});

describe("spinner frames", () => {
  test("ten braille frames at an 80 ms interval", () => {
    expect(SPINNER_FRAMES).toHaveLength(10);
    expect(SPINNER_FRAMES[0]).toBe("⠋");
    expect(SPINNER_INTERVAL_MS).toBe(80);
  });
});
