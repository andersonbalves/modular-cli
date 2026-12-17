import { cliError } from "@modular-cli/sdk";
import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { computeExecutionEnv, isCiValue } from "./execution-env.js";
import { renderFailure, renderSuccess, renderTable } from "./render-human.js";

const flags = {
  json: false,
  noTui: false,
  simulateTui: false,
  verbose: false,
  debugTelemetry: false,
};

describe("REQ-CMD-05 execution env", () => {
  test.each([
    [undefined, false],
    ["", false],
    ["false", false],
    ["FALSE", false],
    ["0", false],
    [" 0 ", false],
    ["1", true],
    ["true", true],
    ["yes", true],
  ])("CI=%j is %s", (value, expected) => {
    expect(isCiValue(value)).toBe(expected);
  });

  test("a TTY needs both stdin and stdout", () => {
    const base = { ci: undefined };
    expect(computeExecutionEnv({ ...base, stdinIsTty: true, stdoutIsTty: true }, flags).isTty).toBe(
      true,
    );
    expect(
      computeExecutionEnv({ ...base, stdinIsTty: true, stdoutIsTty: false }, flags).isTty,
    ).toBe(false);
    expect(
      computeExecutionEnv({ ...base, stdinIsTty: false, stdoutIsTty: true }, flags).isTty,
    ).toBe(false);
  });

  test("--simulate-tui stands in for a terminal", () => {
    const facts = { stdinIsTty: false, stdoutIsTty: false, ci: undefined };
    expect(computeExecutionEnv(facts, { ...flags, simulateTui: true }).isTty).toBe(true);
    expect(computeExecutionEnv(facts, flags).isTty).toBe(false);
  });

  test("flags map to the env", () => {
    expect(
      computeExecutionEnv(
        { stdinIsTty: true, stdoutIsTty: true, ci: "1" },
        { ...flags, json: true, noTui: true, simulateTui: true },
      ),
    ).toEqual({ isTty: true, isCi: true, jsonOutput: true, forceNoTui: true, simulateTui: true });
  });
});

describe("REQ-CMD-06 human output", () => {
  test("message only", () => {
    expect(renderSuccess({ data: { a: 1 }, message: "Feito." })).toBe("Feito.\n");
  });

  test("message and table", () => {
    const text = renderSuccess({
      data: null,
      message: "2 itens",
      table: {
        columns: [
          { key: "id", header: "ID" },
          { key: "name", header: "Nome" },
        ],
        rows: [
          { id: 1, name: "alfa" },
          { id: 22, name: null },
        ],
      },
    });
    expect(text).toBe("2 itens\n\nID  Nome\n--  ----\n1   alfa\n22\n");
  });

  test("without message or table the data is indented JSON", () => {
    expect(renderSuccess({ data: { a: [1] } })).toBe('{\n  "a": [\n    1\n  ]\n}\n');
  });

  test("failure shows category, message and hint", () => {
    expect(
      renderFailure(
        cliError.notFound("SKILL_NOT_FOUND", "Skill não encontrada.", { hint: "Use skills list." }),
      ),
    ).toBe("✖ [NOT_FOUND] Skill não encontrada.\n  Dica: Use skills list.\n");
  });

  test("failure without hint is one line", () => {
    expect(renderFailure(cliError.validation("X", "ruim"))).toBe("✖ [VALIDATION] ruim\n");
  });

  test("a table row is never wider than its widest cell plus separators", () => {
    fc.assert(
      fc.property(
        fc.array(fc.string({ maxLength: 8 }), { minLength: 1, maxLength: 5 }),
        (cells) => {
          const text = renderTable({
            columns: [{ key: "c", header: "H" }],
            rows: cells.map((c) => ({ c })),
          });
          const widest = Math.max(1, ...cells.map((c) => c.length));
          for (const line of text.split("\n")) expect(line.length).toBeLessThanOrEqual(widest);
        },
      ),
    );
  });
});
