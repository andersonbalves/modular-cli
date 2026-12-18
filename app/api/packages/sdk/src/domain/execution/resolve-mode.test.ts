import { describe, expect, test } from "vitest";
import type { CommandInput, ExecutionEnv } from "./execution-env.js";
import {
  canOpenTui,
  resolveExecutionMode,
  tuiWhenFlag,
  tuiWhenInteractive,
  tuiWhenMissingArgs,
} from "./resolve-mode.js";

const interactive: ExecutionEnv = {
  isTty: true,
  isCi: false,
  jsonOutput: false,
  forceNoTui: false,
  simulateTui: false,
};
const input = (
  args: CommandInput["args"] = {},
  options: CommandInput["options"] = {},
): CommandInput => ({
  args,
  options,
});

describe("REQ-ADDON-06 execution mode helpers", () => {
  test("canOpenTui needs an interactive, non-CI terminal and no opt-out", () => {
    expect(canOpenTui(interactive)).toBe(true);
    expect(canOpenTui({ ...interactive, isTty: false })).toBe(false);
    expect(canOpenTui({ ...interactive, isCi: true })).toBe(false);
    expect(canOpenTui({ ...interactive, jsonOutput: true })).toBe(false);
    expect(canOpenTui({ ...interactive, forceNoTui: true })).toBe(false);
  });

  test("missing argument opens the TUI interactively", () => {
    const resolve = tuiWhenMissingArgs(["name"]);
    expect(resolve(input({ name: "" }), interactive)).toBe("tui");
    expect(resolve(input({}), interactive)).toBe("tui");
    expect(resolve(input({ name: [] }), interactive)).toBe("tui");
    expect(resolve(input({ name: "x" }), interactive)).toBe("headless");
    expect(resolve(input({ name: ["a"] }), interactive)).toBe("headless");
  });

  test("flag opens the TUI only when set", () => {
    const resolve = tuiWhenFlag("interactive");
    expect(resolve(input({}, { interactive: true }), interactive)).toBe("tui");
    expect(resolve(input({}, { interactive: false }), interactive)).toBe("headless");
    expect(resolve(input(), interactive)).toBe("headless");
  });

  test("interactive helper opens whenever it can", () => {
    expect(tuiWhenInteractive(input(), interactive)).toBe("tui");
    expect(tuiWhenInteractive(input(), { ...interactive, isCi: true })).toBe("headless");
  });

  test("simulated TUI opens without the helper's own condition", () => {
    const env = { ...interactive, simulateTui: true };
    expect(tuiWhenMissingArgs(["name"])(input({ name: "x" }), env)).toBe("tui");
    expect(tuiWhenFlag("f")(input(), env)).toBe("tui");
  });

  test("resolveExecutionMode: headless without resolveMode or loadTui, and never forced", () => {
    const loadTui = () => Promise.resolve({ View: () => null });
    const loadHeadless = () => Promise.resolve({ execute: () => null as never });
    expect(resolveExecutionMode({ loadHeadless, loadTui }, input(), interactive)).toBe("headless");
    expect(
      resolveExecutionMode({ loadHeadless, resolveMode: tuiWhenInteractive }, input(), interactive),
    ).toBe("headless");
    expect(
      resolveExecutionMode(
        { loadHeadless, resolveMode: tuiWhenInteractive, loadTui },
        input(),
        interactive,
      ),
    ).toBe("tui");
    expect(
      resolveExecutionMode({ loadHeadless, resolveMode: () => "tui", loadTui }, input(), {
        ...interactive,
        isCi: true,
      }),
    ).toBe("headless");
  });

  test("REQ-ADDON-06 a view-only command resolves to tui, even where the TUI cannot open", () => {
    const loadTui = () => Promise.resolve({ View: () => null });
    expect(resolveExecutionMode({ loadTui }, input(), interactive)).toBe("tui");
    expect(resolveExecutionMode({ loadTui }, input(), { ...interactive, isCi: true })).toBe("tui");
    expect(resolveExecutionMode({ loadTui }, input(), { ...interactive, jsonOutput: true })).toBe(
      "tui",
    );
    expect(
      resolveExecutionMode({ loadTui, resolveMode: () => "headless" }, input(), {
        ...interactive,
        forceNoTui: true,
      }),
    ).toBe("tui");
  });
});
