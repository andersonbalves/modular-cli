import { describe, expect, test } from "vitest";
import { createUiHost, createUiSession, type UiRuntime } from "./ui-adapter.js";

const ESC = String.fromCharCode(27);
const CLEAR = `\r${ESC}[2K`;
const HIDE = `${ESC}[?25l`;
const SHOW = `${ESC}[?25h`;

/** A fake terminal: every write in order, a manual clock and manual timers. */
const rig = (
  facts: { stderrIsTty: boolean; ci: boolean; columns?: number },
  options: { verbose?: boolean; failWrites?: boolean } = {},
) => {
  const writes: string[] = [];
  const state = { time: 0, ticks: [] as (() => void)[], cleared: 0 };
  const runtime: UiRuntime = {
    write: (text) => {
      if (options.failWrites === true) throw new Error("EPIPE");
      writes.push(text);
    },
    facts,
    now: () => state.time,
    timers: {
      setInterval: (callback) => (state.ticks.push(callback), state.ticks.length),
      clearInterval: () => void (state.cleared += 1),
    },
  };
  const controller = new AbortController();
  const session = createUiSession(runtime, {
    verbose: options.verbose ?? false,
    json: false,
    signal: controller.signal,
  });
  const tick = (ms = 80) => {
    state.time += ms;
    for (const callback of state.ticks) callback();
  };
  return { writes, state, session, controller, tick, runtime };
};

const TTY = { stderrIsTty: true, ci: false, columns: 40 };
const text = (writes: readonly string[]) => writes.join("");

describe("REQ-PRES-07 animated on a terminal outside CI", () => {
  test("a progress updates one line in place, hides the cursor and clears the line when done", () => {
    const { writes, session, state } = rig(TTY);
    const progress = session.ui.progress({ total: 10, label: "baixando" });
    for (let step = 0; step < 10; step += 1) {
      state.time += 100;
      progress.advance();
    }
    expect(writes[0]).toBe(HIDE);
    expect(writes.at(-1)).toContain("100%");
    progress.done();
    expect(writes.slice(-2)).toEqual([CLEAR, SHOW]);
    expect(text(writes)).not.toContain("\n");
  });

  test("the spinner animates on the timer and ends as a success line", () => {
    const { writes, session, tick } = rig(TTY);
    const spinner = session.ui.spinner("carregando");
    const first = writes.at(-1);
    tick();
    expect(writes.at(-1)).not.toBe(first);
    expect(writes.at(-1)).toContain("carregando");
    spinner.succeed("pronto");
    expect(text(writes)).toContain("✔ pronto\n");
    expect(writes.at(-1)).toBe(SHOW);
  });

  test("a failed spinner leaves a failure line and stop leaves none", () => {
    const failed = rig(TTY);
    failed.session.ui.spinner("a").fail("deu ruim");
    expect(text(failed.writes)).toContain("✖ deu ruim\n");
    const stopped = rig(TTY);
    stopped.session.ui.spinner("a").stop();
    expect(text(stopped.writes)).not.toContain("\n");
  });

  test("redraws between ticks are throttled to ten per second", () => {
    const { writes, session, state } = rig(TTY);
    const progress = session.ui.progress({ total: 100 });
    state.time = 1000;
    progress.advance();
    const afterFirst = writes.length;
    state.time += 10;
    progress.advance();
    progress.advance();
    expect(writes.length).toBe(afterFirst);
    state.time += 100;
    progress.advance();
    expect(writes.length).toBe(afterFirst + 1);
  });

  test("the line never exceeds the terminal width", () => {
    const { writes, session } = rig({ ...TTY, columns: 24 });
    session.ui.spinner("uma etiqueta muito longa para esta janela estreita");
    session.ui.progress({ total: 3, label: "outra etiqueta bem comprida também" }).advance();
    for (const write of writes) {
      const line = write.replaceAll(CLEAR, "").replaceAll(HIDE, "");
      expect([...line].length).toBeLessThanOrEqual(23);
    }
  });

  test("with several handles the newest shows and the previous returns when it ends", () => {
    const { writes, session } = rig(TTY);
    session.ui.spinner("externo");
    const inner = session.ui.spinner("interno");
    expect(writes.at(-1)).toContain("interno");
    inner.stop();
    expect(writes.at(-1)).toContain("externo");
  });

  test("the timer stops when the last handle ends", () => {
    const { session, state } = rig(TTY);
    session.ui.spinner("a").stop();
    expect(state.cleared).toBe(1);
  });
});

describe("REQ-PRES-07 milestones", () => {
  const CI = { stderrIsTty: true, ci: true };

  test("with --verbose in CI: a line at start, at each 10% and at the end", () => {
    const { writes, session } = rig(CI, { verbose: true });
    const progress = session.ui.progress({ total: 10, label: "copiando" });
    for (let step = 0; step < 10; step += 1) progress.advance();
    progress.done();
    expect(writes).toEqual([
      "copiando: iniciado\n",
      ...Array.from({ length: 10 }, (_, index) => `copiando: ${(index + 1) * 10}%\n`),
      "copiando: concluído\n",
    ]);
  });

  test("a jump crosses several marks and a repeat writes none", () => {
    const { writes, session } = rig({ stderrIsTty: false, ci: false }, { verbose: true });
    const progress = session.ui.progress({ total: 100, label: "p" });
    progress.set(35);
    progress.set(35);
    progress.set(20);
    expect(writes.slice(1)).toEqual(["p: 10%\n", "p: 20%\n", "p: 30%\n"]);
  });

  test("an indeterminate progress and a spinner only write start and end", () => {
    const { writes, session } = rig(CI, { verbose: true });
    session.ui.progress({ total: 0, label: "a" }).advance();
    session.ui.spinner("b").succeed("pronto");
    expect(writes).toEqual(["a: iniciado\n", "b: iniciado\n", "b: pronto\n"]);
  });

  test("a failed progress says it failed", () => {
    const { writes, session } = rig(CI, { verbose: true });
    session.ui.progress({ total: 2, label: "x" }).fail();
    expect(writes.at(-1)).toBe("x: falhou\n");
  });

  test("a stopped spinner says it ended", () => {
    const { writes, session } = rig(CI, { verbose: true });
    session.ui.spinner("x").stop();
    expect(writes.at(-1)).toBe("x: encerrado\n");
  });
});

describe("REQ-PRES-07 silent", () => {
  test.each([
    ["stderr redirected", { stderrIsTty: false, ci: false }],
    ["CI", { stderrIsTty: true, ci: true }],
  ])("%s without --verbose writes nothing", (_label, facts) => {
    const { writes, session } = rig(facts);
    const progress = session.ui.progress({ total: 2, label: "x" });
    progress.advance();
    progress.done();
    session.ui.spinner("y").succeed("ok");
    session.close();
    expect(writes).toEqual([]);
  });
});

describe("REQ-PRES-08 progress semantics through the adapter", () => {
  test("a finished handle ignores later calls", () => {
    const { writes, session } = rig({ stderrIsTty: false, ci: false }, { verbose: true });
    const progress = session.ui.progress({ total: 2, label: "x" });
    progress.done();
    const before = writes.length;
    progress.advance();
    progress.set(2);
    progress.fail();
    progress.done();
    expect(writes.length).toBe(before);
  });

  test("advancing past the total stays at 100%", () => {
    const { writes, session, state } = rig(TTY);
    const progress = session.ui.progress({ total: 3 });
    for (let step = 0; step < 5; step += 1) {
      state.time += 100;
      progress.advance();
    }
    expect(writes.at(-1)).toContain("100%");
  });

  test("a handle left open is cleared when the session closes", () => {
    const { writes, session, state } = rig(TTY);
    session.ui.progress({ total: 4, label: "aberta" });
    session.close();
    expect(writes.slice(-2)).toEqual([CLEAR, SHOW]);
    expect(state.cleared).toBe(1);
    const before = writes.length;
    session.close();
    expect(writes.length).toBe(before);
  });

  test("handles opened after the session closed do nothing", () => {
    const { writes, session } = rig(TTY);
    session.close();
    const before = writes.length;
    session.ui.spinner("tarde").update("x");
    session.ui.progress({ total: 2 }).advance();
    expect(writes.length).toBe(before);
  });
});

describe("REQ-PRES-09 the port never changes the outcome", () => {
  test("closed stderr: no call throws", () => {
    const { session } = rig(TTY, { failWrites: true });
    expect(() => {
      const progress = session.ui.progress({ total: 3, label: "x" });
      progress.advance();
      progress.done();
      session.ui.spinner("y").fail("z");
      session.writeStderr("log\n");
      session.close();
    }).not.toThrow();
  });

  test("hostile arguments are tolerated", () => {
    const { session } = rig(TTY);
    expect(() => {
      const progress = session.ui.progress({ total: Number.NaN, label: 3 as never });
      progress.advance(-4);
      progress.advance(Number.POSITIVE_INFINITY);
      progress.set(Number.NaN, 7 as never);
      session.ui.progress(undefined as never);
      session.ui.spinner(undefined as never).update(null as never);
    }).not.toThrow();
  });

  test("addon text can never move the cursor or clear the screen", () => {
    const { writes, session } = rig(TTY);
    session.ui.spinner(`a${ESC}[2Jb\nc\u0007`).succeed(`ok${ESC}[H\nfim`);
    expect(text(writes)).not.toContain(`${ESC}[2J`);
    expect(text(writes)).not.toContain(`${ESC}[H`);
    expect(text(writes)).toContain("✔ ok fim\n");
  });
});

describe("REQ-PRES-10 cancellation and logs", () => {
  test("Ctrl+C clears the line and restores the cursor", () => {
    const { writes, session, controller, state } = rig(TTY);
    session.ui.progress({ total: 10, label: "x" }).advance();
    controller.abort();
    expect(writes.slice(-2)).toEqual([CLEAR, SHOW]);
    expect(state.cleared).toBe(1);
  });

  test("a session opened already aborted never draws", () => {
    const controller = new AbortController();
    controller.abort();
    const writes: string[] = [];
    const session = createUiSession(
      {
        write: (value) => void writes.push(value),
        facts: TTY,
        now: () => 0,
        timers: { setInterval: () => 0, clearInterval: () => {} },
      },
      { verbose: false, json: false, signal: controller.signal },
    );
    session.ui.spinner("x");
    expect(writes).toEqual([]);
  });

  test("a log line appears whole and the active line is redrawn below it", () => {
    const { writes, session } = rig(TTY);
    session.ui.spinner("rodando");
    writes.length = 0;
    session.writeStderr("[info] a: oi\n");
    expect(writes).toHaveLength(1);
    expect(writes[0]).toMatch(new RegExp(`^\\r${ESC}\\[2K\\[info\\] a: oi\\n.*rodando`, "u"));
  });
});

describe("createUiHost", () => {
  test("opens a session through the engine port", async () => {
    const { runtime, controller } = rig(TTY);
    const session = await createUiHost(runtime).open({
      verbose: false,
      json: true,
      signal: controller.signal,
    });
    expect(typeof session.ui.spinner).toBe("function");
    expect(typeof session.writeStderr).toBe("function");
  });
});
