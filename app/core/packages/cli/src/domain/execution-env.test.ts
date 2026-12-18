import { describe, expect, test } from "vitest";
import { computeExecutionEnv, isCiValue } from "./execution-env.js";

const flags = {
  json: false,
  noTui: false,
  simulateTui: false,
  verbose: false,
  debugTelemetry: false,
};

describe("REQ-CMD-05 execution environment", () => {
  test.each([
    [undefined, false],
    ["", false],
    [" FALSE ", false],
    ["0", false],
    ["1", true],
  ])("CI=%j counts as %s", (value, expected) => {
    expect(isCiValue(value)).toBe(expected);
  });

  test("needs both streams to be a terminal unless the TUI is simulated", () => {
    const facts = { stdinIsTty: true, stdoutIsTty: false, ci: undefined };
    expect(computeExecutionEnv(facts, flags).isTty).toBe(false);
    expect(computeExecutionEnv(facts, { ...flags, simulateTui: true })).toMatchObject({
      isTty: true,
      simulateTui: true,
    });
    expect(computeExecutionEnv(facts, { ...flags, json: true, noTui: true })).toMatchObject({
      jsonOutput: true,
      forceNoTui: true,
    });
  });
});
