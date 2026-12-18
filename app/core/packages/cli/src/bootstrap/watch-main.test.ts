import { describe, expect, test, vi } from "vitest";
import { pollIntervalOf, runWatchMain, type WatchProcessFacts } from "./watch-main.js";

const makeFacts = (overrides: Partial<WatchProcessFacts> = {}) => {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const facts: WatchProcessFacts = {
    argv: ["--watch", "hello", "say"],
    env: {},
    cwd: "/nowhere",
    platform: "linux",
    execPath: "/node",
    execArgv: [],
    entry: "/entry.mjs",
    stdinIsTty: false,
    stderrIsTty: false,
    stdin: {},
    writeStdout: (t) => stdout.push(t),
    writeStderr: (t) => stderr.push(t),
    onInterrupt: vi.fn(() => () => {}),
    ...overrides,
  };
  return { facts, stdout, stderr };
};

describe("REQ-WATCH-05 guards before any child starts", () => {
  test("CI fails with WATCH_IN_CI, exit 2, on stderr in text mode", async () => {
    const { facts, stdout, stderr } = makeFacts({
      env: { CI: "true", MODULAR_CLI_DEV_ADDONS: "/x" },
    });
    await expect(runWatchMain(facts)).resolves.toBe(2);
    expect(stderr.join("")).toContain("--watch não pode ser usado em CI.");
    expect(stdout).toEqual([]);
    expect(facts.onInterrupt).not.toHaveBeenCalled();
  });

  test("nothing to watch fails with NOTHING_TO_WATCH and names the variable", async () => {
    const { facts, stderr } = makeFacts();
    await expect(runWatchMain(facts)).resolves.toBe(2);
    expect(stderr.join("")).toContain("MODULAR_CLI_DEV_ADDONS");
  });

  test("with --json the guard failure is one envelope on stdout and nothing on stderr", async () => {
    const { facts, stdout, stderr } = makeFacts({
      argv: ["--watch", "hello", "say", "--json"],
      env: { CI: "1" },
    });
    await expect(runWatchMain(facts)).resolves.toBe(2);
    const envelope = JSON.parse(stdout.join("")) as {
      ok: boolean;
      error: { code: string; source: string };
    };
    expect(envelope).toMatchObject({ ok: false, error: { code: "WATCH_IN_CI", source: "host" } });
    expect(stderr).toEqual([]);
  });
});

describe("REQ-WATCH-09 polling variable", () => {
  test("a positive number selects polling; anything else does not", () => {
    expect(pollIntervalOf("500")).toBe(500);
    expect(pollIntervalOf("0")).toBeUndefined();
    expect(pollIntervalOf("-5")).toBeUndefined();
    expect(pollIntervalOf("abc")).toBeUndefined();
    expect(pollIntervalOf(undefined)).toBeUndefined();
  });
});
