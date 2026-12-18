import { describe, expect, test } from "vitest";
import { createUiHost, createUiSession, type UiRuntime } from "./ui-adapter.js";

const runtime = (writes: string[], facts: UiRuntime["facts"]): UiRuntime => ({
  write: (text) => void writes.push(text),
  facts,
  now: () => 0,
  timers: { setInterval: () => 1, clearInterval: () => {} },
});
const request = (verbose = false) => ({
  verbose,
  json: false,
  signal: new AbortController().signal,
});

describe("REQ-PRES-06 createUiSession", () => {
  test("offers spinner and progress, and the stderr the logger shares", () => {
    const writes: string[] = [];
    const session = createUiSession(runtime(writes, { stderrIsTty: false, ci: false }), request());
    expect(typeof session.ui.spinner).toBe("function");
    expect(typeof session.ui.progress).toBe("function");
    session.writeStderr("[info] a: oi\n");
    expect(writes).toEqual(["[info] a: oi\n"]);
  });

  test("never writes to stdout: the only sink is the injected stderr writer", () => {
    const writes: string[] = [];
    const session = createUiSession(
      runtime(writes, { stderrIsTty: false, ci: true }),
      request(true),
    );
    session.ui.spinner("x").succeed("ok");
    expect(writes).toEqual(["x: iniciado\n", "x: ok\n"]);
  });

  test("close is idempotent", () => {
    const session = createUiSession(runtime([], { stderrIsTty: true, ci: false }), request());
    expect(() => {
      session.close();
      session.close();
    }).not.toThrow();
  });
});

describe("createUiHost", () => {
  test("opens a session per request", async () => {
    const host = createUiHost(runtime([], { stderrIsTty: false, ci: false }));
    const [first, second] = await Promise.all([host.open(request()), host.open(request())]);
    expect(first).not.toBe(second);
  });
});
