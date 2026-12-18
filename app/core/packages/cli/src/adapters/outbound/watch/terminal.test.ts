import { describe, expect, test, vi } from "vitest";
import { createTerminal, SHOW_CURSOR } from "./terminal.js";

describe("REQ-WATCH-07 terminal restoration", () => {
  test("shows the cursor and leaves raw mode on a terminal", () => {
    const setRawMode = vi.fn();
    const out: string[] = [];
    createTerminal({
      stdinIsTty: true,
      stdoutIsTty: true,
      stdin: { setRawMode },
      writeStdout: (t) => out.push(t),
    }).restore();
    expect(out).toEqual([SHOW_CURSOR]);
    expect(setRawMode).toHaveBeenCalledWith(false);
  });

  test("writes nothing and keeps stdin alone when neither stream is a terminal", () => {
    const setRawMode = vi.fn();
    const out: string[] = [];
    createTerminal({
      stdinIsTty: false,
      stdoutIsTty: false,
      stdin: { setRawMode },
      writeStdout: (t) => out.push(t),
    }).restore();
    expect(out).toEqual([]);
    expect(setRawMode).not.toHaveBeenCalled();
  });

  test("tolerates a stdin without setRawMode", () => {
    expect(() =>
      createTerminal({
        stdinIsTty: true,
        stdoutIsTty: true,
        stdin: {},
        writeStdout: () => {},
      }).restore(),
    ).not.toThrow();
  });
});
