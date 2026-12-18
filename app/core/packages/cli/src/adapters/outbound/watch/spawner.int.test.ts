import { spawn } from "node:child_process";
import { describe, expect, test } from "vitest";
import type { Timers } from "../../../domain/watch/watch-ports.js";
import { createSpawner } from "./spawner.js";

const realTimers: Timers = {
  now: () => Date.now(),
  setTimeout: (cb, ms) => setTimeout(cb, ms),
  clearTimeout: (h) => clearTimeout(h as NodeJS.Timeout),
  setInterval: (cb, ms) => setInterval(cb, ms),
  clearInterval: (h) => clearInterval(h as NodeJS.Timeout),
};

const spawnerFor = (script: string) =>
  createSpawner({
    spawn,
    timers: realTimers,
    platform: process.platform,
    command: process.execPath,
    prefixArgs: ["-e", script, "--"],
    env: process.env,
    killTree: async () => {},
  });

describe("REQ-WATCH-01 and REQ-WATCH-03 with a real child", () => {
  test("the arguments arrive untouched and the exit code is reported", async () => {
    const handle = spawnerFor("process.exit(process.argv[1] === 'a b;$HOME' ? 7 : 1)").spawn([
      "a b;$HOME",
    ]);
    await expect(handle.exited).resolves.toBe(7);
  });

  test("a child that handles SIGTERM ends gracefully", async () => {
    const handle = spawnerFor(
      "process.on('SIGTERM',()=>process.exit(0)); setInterval(()=>{},1000); process.stdout.write('')",
    ).spawn([]);
    await new Promise((r) => setTimeout(r, 300));
    const started = Date.now();
    await handle.stop();
    await expect(handle.exited).resolves.toBe(0);
    expect(Date.now() - started).toBeLessThan(1500);
  });

  test("a child that ignores SIGTERM is killed after two seconds", async () => {
    const handle = spawnerFor("process.on('SIGTERM',()=>{}); setInterval(()=>{},1000)").spawn([]);
    await new Promise((r) => setTimeout(r, 300));
    const started = Date.now();
    await handle.stop();
    const elapsed = Date.now() - started;
    expect(elapsed).toBeGreaterThanOrEqual(1900);
    await expect(handle.exited).resolves.toBe(1);
  });
});
