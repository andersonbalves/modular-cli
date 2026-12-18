import fc from "fast-check";
import { describe, expect, test } from "vitest";
import {
  canOpenTui,
  resolveExecutionMode,
  tuiWhenFlag,
  tuiWhenInteractive,
  tuiWhenMissingArgs,
} from "./resolve-mode.js";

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

  test("property: a view-only command is always tui; with a headless loader it is never tui when the TUI cannot open", () => {
    const loader = () => Promise.resolve({ View: () => null, execute: () => null });
    fc.assert(
      fc.property(envArb, inputArb, (env, cmdInput) => {
        expect(resolveExecutionMode({ loadTui: loader }, cmdInput, env)).toBe("tui");
        const withHeadless = {
          loadHeadless: loader,
          loadTui: loader,
          resolveMode: tuiWhenInteractive,
        };
        if (!canOpenTui(env)) {
          expect(resolveExecutionMode(withHeadless, cmdInput, env)).toBe("headless");
        }
      }),
    );
  });
});
