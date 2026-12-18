import { describe, expect, test, vi } from "vitest";
import { createTerminal, SHOW_CURSOR } from "./terminal.js";

describe("REQ-WATCH-07 terminal restoration", () => {
  test("shows the cursor and leaves raw mode on a terminal", () => {
    const setRawMode = vi.fn();
    const out: string[] = [];
    createTerminal({
      stdinIsTty: true,
      stderrIsTty: true,
      stdin: { setRawMode },
      writeStderr: (t) => out.push(t),
    }).restore();
    expect(out).toEqual([SHOW_CURSOR]);
    expect(setRawMode).toHaveBeenCalledWith(false);
  });

  test("writes nothing and keeps stdin alone when neither stream is a terminal", () => {
    const setRawMode = vi.fn();
    const out: string[] = [];
    createTerminal({
      stdinIsTty: false,
      stderrIsTty: false,
      stdin: { setRawMode },
      writeStderr: (t) => out.push(t),
    }).restore();
    expect(out).toEqual([]);
    expect(setRawMode).not.toHaveBeenCalled();
  });

  test("tolerates a stdin without setRawMode", () => {
    expect(() =>
      createTerminal({
        stdinIsTty: true,
        stderrIsTty: true,
        stdin: {},
        writeStderr: () => {},
      }).restore(),
    ).not.toThrow();
  });

  test("with stty it captures once, before any child, and puts the saved state back each time", () => {
    const setRawMode = vi.fn();
    const stty = { capture: vi.fn(() => "5500:5:bf:8a3b"), apply: vi.fn() };
    const terminal = createTerminal({
      stdinIsTty: true,
      stderrIsTty: true,
      stdin: { setRawMode },
      writeStderr: () => {},
      stty,
    });
    expect(stty.capture).toHaveBeenCalledTimes(1);
    terminal.restore();
    terminal.restore();
    expect(stty.capture).toHaveBeenCalledTimes(1);
    expect(stty.apply.mock.calls).toEqual([["5500:5:bf:8a3b"], ["5500:5:bf:8a3b"]]);
    expect(setRawMode).not.toHaveBeenCalled();
  });

  test("when stty cannot read the state it falls back to leaving raw mode", () => {
    const setRawMode = vi.fn();
    const stty = { capture: vi.fn(() => undefined), apply: vi.fn() };
    createTerminal({
      stdinIsTty: true,
      stderrIsTty: false,
      stdin: { setRawMode },
      writeStderr: () => {},
      stty,
    }).restore();
    expect(stty.apply).not.toHaveBeenCalled();
    expect(setRawMode).toHaveBeenCalledWith(false);
  });

  test("stty is never called when stdin is not a terminal", () => {
    const stty = { capture: vi.fn(() => "x"), apply: vi.fn() };
    createTerminal({
      stdinIsTty: false,
      stderrIsTty: false,
      stdin: {},
      writeStderr: () => {},
      stty,
    }).restore();
    expect(stty.capture).not.toHaveBeenCalled();
    expect(stty.apply).not.toHaveBeenCalled();
  });
});
