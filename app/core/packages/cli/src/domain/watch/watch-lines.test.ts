import { describe, expect, test } from "vitest";
import {
  exitSummaryLine,
  pollingWarningLine,
  restartLine,
  startLine,
  waitingLine,
} from "./watch-lines.js";

describe("REQ-WATCH-01 status lines", () => {
  test("restart names the first changed path", () => {
    expect(restartLine("dist/index.js")).toBe(
      "↻ Alteração em dist/index.js. Reiniciando o comando...",
    );
  });

  test("the exit summary names the code and says it is waiting", () => {
    expect(exitSummaryLine(2)).toBe("Comando finalizou com código 2. Aguardando alterações...");
    expect(exitSummaryLine(0)).toContain("código 0");
  });

  test("waiting line", () => {
    expect(waitingLine()).toBe("Aguardando alterações...");
  });

  test("start line agrees in number", () => {
    expect(startLine(["a"])).toContain("1 local.");
    expect(startLine(["a", "b"])).toContain("2 locais.");
  });

  test("the polling warning names the cause and the interval", () => {
    const line = pollingWarningLine("ENOSPC", 500);
    expect(line).toContain("ENOSPC");
    expect(line).toContain("500 ms");
  });
});
