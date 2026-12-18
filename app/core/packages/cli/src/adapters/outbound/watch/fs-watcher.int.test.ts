import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import type { Timers } from "../../../domain/watch/watch-ports.js";
import { createFsWatcher } from "./fs-watcher.js";

const realTimers: Timers = {
  now: () => Date.now(),
  setTimeout: (cb, ms) => setTimeout(cb, ms),
  clearTimeout: (h) => clearTimeout(h as NodeJS.Timeout),
  setInterval: (cb, ms) => setInterval(cb, ms),
  clearInterval: (h) => clearInterval(h as NodeJS.Timeout),
};

const until = async (predicate: () => boolean, ms = 3000): Promise<void> => {
  const end = Date.now() + ms;
  while (!predicate() && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
};

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "watch-int-"));
  mkdirSync(join(dir, "dist"));
  mkdirSync(join(dir, "node_modules"));
  writeFileSync(join(dir, "package.json"), "{}");
  writeFileSync(join(dir, "dist", "index.js"), "1");
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("REQ-WATCH-02 on a real directory", () => {
  test("a built file change is reported; node_modules and unrelated files are not", async () => {
    const changes: string[] = [];
    const handle = createFsWatcher({ fs, timers: realTimers }).watch(
      [join(dir, "package.json"), join(dir, "dist")],
      (p) => changes.push(p),
      () => {},
    );
    try {
      writeFileSync(join(dir, "node_modules", "x.js"), "x");
      writeFileSync(join(dir, "unrelated.txt"), "x");
      writeFileSync(join(dir, "dist", "index.js"), "changed");
      await until(() => changes.length > 0);
      expect(changes).toContain(join(dir, "dist", "index.js"));
      expect(changes.some((p) => p.includes("node_modules") || p.endsWith("unrelated.txt"))).toBe(
        false,
      );
    } finally {
      handle.close();
    }
  });

  test("package.json changes are reported", async () => {
    const changes: string[] = [];
    const handle = createFsWatcher({ fs, timers: realTimers }).watch(
      [join(dir, "package.json")],
      (p) => changes.push(p),
      () => {},
    );
    try {
      writeFileSync(join(dir, "package.json"), '{"name":"x"}');
      await until(() => changes.length > 0);
      expect(changes).toEqual([join(dir, "package.json")]);
    } finally {
      handle.close();
    }
  });

  test("a rewrite with the same size and mtime reports nothing", async () => {
    const file = join(dir, "dist", "index.js");
    const stamp = new Date(1_000_000);
    utimesSync(file, stamp, stamp);
    const changes: string[] = [];
    const handle = createFsWatcher({ fs, timers: realTimers }).watch(
      [join(dir, "dist")],
      (p) => changes.push(p),
      () => {},
    );
    try {
      writeFileSync(file, "2");
      utimesSync(file, stamp, stamp);
      await new Promise((r) => setTimeout(r, 300));
      expect(changes).toEqual([]);
    } finally {
      handle.close();
    }
  });
});

describe("REQ-WATCH-09 polling on a real directory", () => {
  test("MODULAR_CLI_WATCH_INTERVAL polls and sees a change within the interval", async () => {
    const changes: string[] = [];
    const handle = createFsWatcher({ fs, timers: realTimers, pollIntervalMs: 100 }).watch(
      [join(dir, "dist")],
      (p) => changes.push(p),
      () => {},
    );
    try {
      writeFileSync(join(dir, "dist", "index.js"), "polled change");
      await until(() => changes.length > 0, 1500);
      expect(changes).toEqual([join(dir, "dist", "index.js")]);
    } finally {
      handle.close();
    }
  });
});
