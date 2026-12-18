import { EventEmitter } from "node:events";
import { describe, expect, test, vi } from "vitest";
import { createFakeTimers } from "../../../../test/fake-timers.js";
import { createSpawner, FORCE_AFTER_MS } from "./spawner.js";

const makeChild = () => {
  const child = Object.assign(new EventEmitter(), { pid: 42, kill: vi.fn() });
  return child;
};

const setup = (platform: NodeJS.Platform = "linux") => {
  const child = makeChild();
  const spawn = vi.fn(() => child);
  const timers = createFakeTimers();
  const killTree = vi.fn(async () => void child.emit("exit", 1, null));
  const spawner = createSpawner({
    spawn: spawn as never,
    timers,
    platform,
    command: "/node",
    prefixArgs: ["--flag", "/entry.mjs"],
    env: { A: "1" },
    killTree,
  });
  return { child, spawn, timers, killTree, spawner };
};

describe("REQ-WATCH-01 spawning", () => {
  test("starts the same entry with the arguments untouched, no shell, terminal inherited", () => {
    const { spawn, spawner } = setup();
    spawner.spawn(["hello", "say;rm", "a b"]);
    expect(spawn).toHaveBeenCalledWith(
      "/node",
      ["--flag", "/entry.mjs", "hello", "say;rm", "a b"],
      {
        stdio: "inherit",
        env: { A: "1", MODULAR_CLI_WATCH_CHILD: "1" },
        shell: false,
      },
    );
  });

  test("exited resolves with the exit code, and 1 for a signal or a spawn error", async () => {
    const a = setup();
    const first = a.spawner.spawn([]);
    a.child.emit("exit", 3, null);
    await expect(first.exited).resolves.toBe(3);
    const b = setup();
    const second = b.spawner.spawn([]);
    b.child.emit("exit", null, "SIGKILL");
    await expect(second.exited).resolves.toBe(1);
    const c = setup();
    const third = c.spawner.spawn([]);
    c.child.emit("error", new Error("ENOENT"));
    await expect(third.exited).resolves.toBe(1);
  });
});

describe("REQ-WATCH-03 stopping", () => {
  test("SIGTERM first, and no SIGKILL when the child ends in time", async () => {
    const { child, timers, spawner } = setup();
    const handle = spawner.spawn([]);
    const stopped = handle.stop();
    expect(child.kill).toHaveBeenCalledWith("SIGTERM");
    child.emit("exit", 0, null);
    await stopped;
    timers.advance(FORCE_AFTER_MS * 2);
    expect(child.kill).toHaveBeenCalledTimes(1);
  });

  test("SIGKILL after two seconds when the child ignores SIGTERM", async () => {
    const { child, timers, spawner } = setup();
    const handle = spawner.spawn([]);
    const stopped = handle.stop();
    timers.advance(FORCE_AFTER_MS - 1);
    expect(child.kill).toHaveBeenCalledTimes(1);
    timers.advance(1);
    expect(child.kill).toHaveBeenLastCalledWith("SIGKILL");
    child.emit("exit", null, "SIGKILL");
    await stopped;
  });

  test("stopping a finished child does nothing", async () => {
    const { child, spawner } = setup();
    const handle = spawner.spawn([]);
    child.emit("exit", 0, null);
    await handle.stop();
    expect(child.kill).not.toHaveBeenCalled();
  });

  test("on Windows the process tree is ended instead of signalling", async () => {
    const { child, killTree, spawner } = setup("win32");
    const handle = spawner.spawn([]);
    await handle.stop();
    expect(killTree).toHaveBeenCalledWith(42);
    expect(child.kill).not.toHaveBeenCalled();
  });
});
