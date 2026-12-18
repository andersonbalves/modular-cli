import { describe, expect, test } from "vitest";
import { createFakeTimers } from "../../../test/fake-timers.js";
import { QUIET_MS } from "../../domain/watch/debounce.js";
import type { ChildHandle, SpawnerPort, WatcherPort } from "../../domain/watch/watch-ports.js";
import { runSupervisor, type SupervisorDeps } from "./watch.flow.js";

const plan = { roots: ["/a/dist"], childArgv: ["hello", "say", "--json"] };

const setup = () => {
  const timers = createFakeTimers();
  const stderr: string[] = [];
  const stdout: string[] = [];
  const spawned: { argv: readonly string[]; finish: (code: number) => void; stopped: boolean }[] =
    [];
  let onFile: (path: string) => void = () => {};
  let interrupt: () => void = () => {};
  let restores = 0;
  let closed = false;
  const watcher: WatcherPort = {
    watch: (_roots, onChange) => {
      onFile = onChange;
      return { close: () => void (closed = true) };
    },
  };
  const spawner: SpawnerPort = {
    spawn: (argv): ChildHandle => {
      let resolve: (code: number) => void = () => {};
      const exited = new Promise<number>((r) => (resolve = r));
      const entry = { argv, stopped: false, finish: (code: number) => resolve(code) };
      spawned.push(entry);
      return {
        exited,
        stop: async () => {
          entry.stopped = true;
          resolve(143);
          await exited;
        },
      };
    },
  };
  const deps: SupervisorDeps = {
    watcher,
    spawner,
    timers,
    terminal: { restore: () => void restores++ },
    writeStderr: (t) => stderr.push(t),
    onInterrupt: (listener) => {
      interrupt = listener;
      return () => {};
    },
  };
  const result = runSupervisor(plan, deps);
  const flush = async (): Promise<void> => {
    for (let i = 0; i < 5; i++) await Promise.resolve();
  };
  return {
    timers,
    stderr,
    stdout,
    spawned,
    result,
    flush,
    file: (path: string) => onFile(path),
    interrupt: () => interrupt(),
    restores: () => restores,
    closed: () => closed,
  };
};

describe("REQ-WATCH-01 supervised run", () => {
  test("starts one child with the planned arguments and writes only to stderr", async () => {
    const s = setup();
    expect(s.spawned.map((c) => c.argv)).toEqual([["hello", "say", "--json"]]);
    expect(s.stderr.join("")).toContain("Observando 1 local");
    expect(s.stdout).toEqual([]);
  });
});

describe("REQ-WATCH-03 restart on change", () => {
  test("a burst restarts once, names the first path and starts a new child after the old one ended", async () => {
    const s = setup();
    for (let i = 0; i < 30; i++) s.file(`/a/dist/f${i}.js`);
    s.timers.advance(QUIET_MS - 1);
    expect(s.spawned).toHaveLength(1);
    s.timers.advance(1);
    await s.flush();
    expect(s.spawned[0]?.stopped).toBe(true);
    expect(s.spawned).toHaveLength(2);
    expect(s.stderr.filter((l) => l.includes("Reiniciando"))).toEqual([
      "↻ Alteração em /a/dist/f0.js. Reiniciando o comando...\n",
    ]);
    expect(s.restores()).toBe(1);
  });

  test("a change while idle starts a new run", async () => {
    const s = setup();
    s.spawned[0]?.finish(0);
    await s.flush();
    s.file("/a/dist/i.js");
    s.timers.advance(QUIET_MS);
    await s.flush();
    expect(s.spawned).toHaveLength(2);
  });
});

describe("REQ-WATCH-04 failure does not end the watch", () => {
  test("a failing run prints the code and waits; the next change runs again", async () => {
    const s = setup();
    s.spawned[0]?.finish(1);
    await s.flush();
    expect(s.stderr).toContain("Comando finalizou com código 1. Aguardando alterações...\n");
    expect(s.spawned).toHaveLength(1);
    s.file("/a/dist/fixed.js");
    s.timers.advance(QUIET_MS);
    await s.flush();
    expect(s.spawned).toHaveLength(2);
  });
});

describe("REQ-WATCH-06 signals", () => {
  test("Ctrl+C while a child runs keeps the supervisor alive", async () => {
    const s = setup();
    s.interrupt();
    s.spawned[0]?.finish(130);
    await s.flush();
    let settled = false;
    void s.result.then(() => (settled = true));
    await s.flush();
    expect(settled).toBe(false);
    expect(s.stderr.join("")).toContain("código 130");
  });

  test("Ctrl+C while waiting exits with 0 and closes the watcher", async () => {
    const s = setup();
    s.spawned[0]?.finish(0);
    await s.flush();
    s.timers.advance(5000);
    s.interrupt();
    await expect(s.result).resolves.toBe(0);
    expect(s.closed()).toBe(true);
  });

  test("two presses within a second end the supervisor at once and stop the child", async () => {
    const s = setup();
    s.interrupt();
    s.timers.advance(200);
    s.interrupt();
    await expect(s.result).resolves.toBe(130);
    expect(s.spawned[0]?.stopped).toBe(true);
    expect(s.restores()).toBeGreaterThanOrEqual(1);
  });
});
