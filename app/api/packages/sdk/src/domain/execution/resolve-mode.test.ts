import fc from "fast-check";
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

const envArb = fc.record({
  isTty: fc.boolean(),
  isCi: fc.boolean(),
  jsonOutput: fc.boolean(),
  forceNoTui: fc.boolean(),
  simulateTui: fc.boolean(),
});
const inputArb = fc.record({
  args: fc.dictionary(
    fc.string(),
    fc.oneof(fc.string(), fc.constant(undefined), fc.array(fc.string())),
  ),
  options: fc.dictionary(fc.string(), fc.oneof(fc.string(), fc.boolean(), fc.integer())),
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

  test("property: never tui when it cannot open", () => {
    fc.assert(
      fc.property(
        envArb,
        inputArb,
        fc.array(fc.string()),
        fc.string(),
        (env, cmdInput, names, flag) => {
          if (canOpenTui(env)) return;
          expect(tuiWhenMissingArgs(names)(cmdInput, env)).toBe("headless");
          expect(tuiWhenFlag(flag)(cmdInput, env)).toBe("headless");
          expect(tuiWhenInteractive(cmdInput, env)).toBe("headless");
        },
      ),
    );
  });

  test("resolveExecutionMode: headless without resolveMode or loadTui, and never forced", () => {
    const loadTui = () => Promise.resolve({ View: () => null });
    expect(resolveExecutionMode({ loadTui }, input(), interactive)).toBe("headless");
    expect(resolveExecutionMode({ resolveMode: tuiWhenInteractive }, input(), interactive)).toBe(
      "headless",
    );
    expect(
      resolveExecutionMode({ resolveMode: tuiWhenInteractive, loadTui }, input(), interactive),
    ).toBe("tui");
    expect(
      resolveExecutionMode({ resolveMode: () => "tui", loadTui }, input(), {
        ...interactive,
        isCi: true,
      }),
    ).toBe("headless");
  });
});
