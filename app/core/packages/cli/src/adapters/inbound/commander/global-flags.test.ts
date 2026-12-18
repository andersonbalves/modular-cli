import { describe, expect, test } from "vitest";
import { extractGlobalFlags } from "./global-flags.js";

describe("REQ-CMD global flags", () => {
  test("pulls the flags from anywhere and leaves the rest in order", () => {
    const { flags, rest } = extractGlobalFlags([
      "--json",
      "a",
      "--no-tui",
      "--simulate-tui",
      "--verbose",
      "b",
      "--debug-telemetry",
      "--theme",
      "light",
      "-h",
    ]);
    expect(flags).toEqual({
      json: true,
      noTui: true,
      simulateTui: true,
      verbose: true,
      debugTelemetry: true,
      theme: "light",
    });
    expect(rest).toEqual(["a", "b", "-h"]);
  });

  test("stops at -- and accepts the inline theme", () => {
    const { flags, rest } = extractGlobalFlags(["--theme=dark", "--", "--json"]);
    expect(flags).toMatchObject({ theme: "dark", json: false });
    expect(rest).toEqual(["--", "--json"]);
  });

  test.each([["--theme"], ["--theme="]])("rejects %s without a value", (flag) => {
    expect(extractGlobalFlags([flag]).error).toBe("A opção --theme requer um valor.");
  });

  test("does not take the next flag as the theme", () => {
    const result = extractGlobalFlags(["--theme", "--json"]);
    expect(result.error).toBeDefined();
    expect(result.flags.json).toBe(true);
  });
});
