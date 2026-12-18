import { describe, expect, test } from "vitest";
import { SPINNER_FRAMES } from "./status-kinds.js";
import { TASK_STATUSES, TASK_STATUS_KINDS, taskLine } from "./task-status.js";

describe("REQ-TUI-09 task statuses", () => {
  test("lists the five statuses with symbol, label and token", () => {
    expect(TASK_STATUSES).toEqual(["pending", "running", "done", "failed", "skipped"]);
    expect(TASK_STATUS_KINDS).toEqual({
      pending: { token: "text.muted", symbol: "○", label: "Pendente" },
      running: { token: "accent", symbol: "⠋", label: "Em andamento" },
      done: { token: "status.success", symbol: "✔", label: "Concluída" },
      failed: { token: "status.error", symbol: "✖", label: "Falhou" },
      skipped: { token: "text.secondary", symbol: "⊘", label: "Ignorada" },
    });
  });

  test("every status has its own symbol and label, so none relies on color", () => {
    const kinds = TASK_STATUSES.map((status) => TASK_STATUS_KINDS[status]);
    expect(new Set(kinds.map((kind) => kind.symbol)).size).toBe(kinds.length);
    expect(new Set(kinds.map((kind) => kind.label)).size).toBe(kinds.length);
  });
});

describe("REQ-TUI-09 taskLine", () => {
  test("is the symbol and the text, the running symbol following the frame", () => {
    expect(taskLine("done", "compilar", 40)).toBe("✔ compilar");
    expect(taskLine("pending", "testar", 40)).toBe("○ testar");
    expect(taskLine("running", "publicar", 40, 0)).toBe(`${SPINNER_FRAMES[0]} publicar`);
    expect(taskLine("running", "publicar", 40, 3)).toBe(`${SPINNER_FRAMES[3]} publicar`);
    expect(taskLine("running", "publicar", 40, SPINNER_FRAMES.length)).toBe(
      `${SPINNER_FRAMES[0]} publicar`,
    );
  });

  test("a long text is cut with an ellipsis and the line never exceeds the width", () => {
    const line = taskLine("failed", "um texto muito comprido para a largura", 12);
    expect(line).toBe("✖ um texto …");
    expect([...line].length).toBe(12);
  });

  test("a tiny width keeps the symbol or less, never more than the width", () => {
    expect(taskLine("done", "abc", 2)).toBe("✔");
    expect(taskLine("done", "abc", 1)).toBe("✔");
    expect(taskLine("done", "abc", 0)).toBe("");
  });

  test("newlines in the text become spaces", () => {
    expect(taskLine("pending", "a\nb", 20)).toBe("○ a b");
  });
});
