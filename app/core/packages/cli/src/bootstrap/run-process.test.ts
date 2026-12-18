import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { npmCommandFor } from "./npm-command.js";
import type { ProcessFacts } from "./wire.js";
import { runProcess } from "./run-process.js";

const { wireMock, runMock, createCliMock, watchMock } = vi.hoisted(() => {
  const runMock = vi.fn(async (_argv: string[], _signal: AbortSignal) => 0);
  return {
    runMock,
    watchMock: vi.fn(async (_facts: unknown, _options: unknown) => 0),
    wireMock: vi.fn(async (_facts: ProcessFacts, _options: unknown) => ({ runtime: true })),
    createCliMock: vi.fn(() => ({ run: runMock })),
  };
});

vi.mock("./wire.js", () => ({ wire: wireMock }));
vi.mock("./create-cli.js", () => ({ createCli: createCliMock }));
vi.mock("./watch-main.js", () => ({ runWatchMain: watchMock }));

const packageJson = JSON.parse(
  readFileSync(new URL("../../package.json", import.meta.url), "utf8"),
) as { version: string; dependencies: Record<string, string> };

let handlers: Record<string, (...args: unknown[]) => void>;
let exitCodes: number[];
let stdoutChunks: string[];
let stderrChunks: string[];

beforeEach(() => {
  handlers = {};
  exitCodes = [];
  stdoutChunks = [];
  stderrChunks = [];
  // Capture the handlers instead of installing them on the test runner process.
  vi.spyOn(process, "on").mockImplementation(((event: string, listener: never) => {
    handlers[event] = listener;
    return process;
  }) as never);
  vi.spyOn(process, "exit").mockImplementation(((code?: number) => {
    exitCodes.push(code ?? 0);
    return undefined as never;
  }) as never);
  vi.spyOn(process.stdout, "write").mockImplementation(((chunk: string, cb?: () => void) => {
    if (chunk) stdoutChunks.push(String(chunk));
    cb?.();
    return true;
  }) as never);
  vi.spyOn(process.stderr, "write").mockImplementation(((chunk: string, cb?: () => void) => {
    if (chunk) stderrChunks.push(String(chunk));
    cb?.();
    return true;
  }) as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  runMock.mockReset();
  runMock.mockImplementation(async () => 0);
  watchMock.mockReset();
  watchMock.mockImplementation(async () => 0);
});

const withArgv = async (args: string[], body: () => Promise<void>): Promise<void> => {
  const argv = process.argv;
  process.argv = ["node", "modular-cli", ...args];
  try {
    await body();
  } finally {
    process.argv = argv;
  }
};

describe("runProcess", () => {
  test("wires the process facts with this package's version and the SDK line", async () => {
    await runProcess();

    const [facts] = wireMock.mock.calls[0] as [ProcessFacts, unknown];
    expect(facts.version).toBe(packageJson.version);
    // The dependency is a dev build (`x.y.z-dev.<stamp>`); the host reports its line `x.y.z`.
    expect(facts.sdkVersion).toBe(packageJson.dependencies["@modular-cli/sdk"]?.replace(/-.*/, ""));
    expect(facts.sdkVersion).toMatch(/^\d+\.\d+\.\d+$/);
    expect(facts.cwd).toBe(process.cwd());
    expect(facts.platform).toBe(process.platform);
    expect(facts.env).toBe(process.env);
  });

  test("passes a policy override only when one is given (acceptance entry)", async () => {
    const policySource = { load: vi.fn() } as never;
    await runProcess({ policySource });
    expect((wireMock.mock.calls[0] as [ProcessFacts, { policySource?: unknown }])[1]).toEqual({
      policySource,
    });

    wireMock.mockClear();
    await runProcess();
    expect((wireMock.mock.calls[0] as [ProcessFacts, unknown])[1]).toEqual({});
  });

  test("gives the wiring the npm command of the development entry", async () => {
    await runProcess({ development: true });
    const [facts] = wireMock.mock.calls[0] as [ProcessFacts, unknown];
    expect(facts.npmCommand).toEqual(npmCommandFor(process.execPath, process.platform, true));
  });

  test("exits with the code of the command and passes the argv after the node executable", async () => {
    runMock.mockImplementation(async () => 3);
    const argv = process.argv;
    process.argv = ["node", "modular-cli", "skills", "list", "--json"];
    try {
      await runProcess();
    } finally {
      process.argv = argv;
    }
    expect(runMock).toHaveBeenCalledWith(["skills", "list", "--json"], expect.any(AbortSignal));
    expect(exitCodes).toEqual([3]);
  });

  test("the first SIGINT aborts the running command; the second exits with 130", async () => {
    let received: AbortSignal | undefined;
    runMock.mockImplementation(async (_argv, signal) => {
      received = signal;
      return 0;
    });
    await runProcess();

    handlers["SIGINT"]?.();
    expect(received?.aborted).toBe(true);
    expect(exitCodes).toEqual([0]);

    handlers["SIGINT"]?.();
    expect(exitCodes).toEqual([0, 130]);
  });

  test("an uncaught error prints a neutral message in text mode and exits 1", async () => {
    await runProcess();
    handlers["uncaughtException"]?.(new Error("boom"));

    expect(stderrChunks.join("")).toContain("Erro inesperado na CLI.");
    expect(stderrChunks.join("")).not.toContain("boom");
    expect(exitCodes).toEqual([0, 1]);
  });

  test("an unhandled rejection in --json mode prints a JSON error envelope", async () => {
    const argv = process.argv;
    process.argv = ["node", "modular-cli", "self", "update", "--json"];
    try {
      await runProcess();
      handlers["unhandledRejection"]?.(new Error("boom"));
    } finally {
      process.argv = argv;
    }

    const envelope = JSON.parse(stdoutChunks.join("").trim().split("\n").at(-1) ?? "") as {
      ok: boolean;
      error: { code: string };
    };
    expect(envelope.ok).toBe(false);
    expect(envelope.error.code).toBe("UNEXPECTED_FAILURE");
    expect(stdoutChunks.join("")).not.toContain("boom");
    expect(exitCodes.at(-1)).toBe(1);
  });
});

describe("REQ-CMD-11 and REQ-WATCH-01 the watch hook", () => {
  test("a leading --watch runs the supervisor before the boot and exits with its code", async () => {
    watchMock.mockImplementation(async () => 2);
    await withArgv(["--watch", "hello", "say"], () => runProcess().then(() => undefined));
    expect(watchMock).toHaveBeenCalledTimes(1);
    expect((watchMock.mock.calls[0] as [{ argv: string[] }, unknown])[0].argv).toEqual([
      "--watch",
      "hello",
      "say",
    ]);
    expect(wireMock).not.toHaveBeenCalled();
    expect(createCliMock).not.toHaveBeenCalled();
    expect(exitCodes).toEqual([2]);
  });

  test("--watch anywhere else belongs to the command and no supervisor starts", async () => {
    await withArgv(["tail", "logs", "--watch"], () => runProcess().then(() => undefined));
    expect(watchMock).not.toHaveBeenCalled();
    expect(runMock).toHaveBeenCalledWith(["tail", "logs", "--watch"], expect.any(AbortSignal));
  });

  test("the supervisor does not take the SIGINT of the command: only its own listener", async () => {
    await withArgv(["--watch", "hello"], () => runProcess().then(() => undefined));
    expect(handlers["SIGINT"]).toBeUndefined();
  });

  test("extra roots reach the supervisor only from a development entry", async () => {
    await withArgv(["--watch", "x"], () =>
      runProcess({ extraRoots: ["/r"] }).then(() => undefined),
    );
    expect(watchMock.mock.calls[0]?.[1]).toEqual({});
    watchMock.mockClear();
    await withArgv(["--watch", "x"], () =>
      runProcess({ development: true, extraRoots: ["/r"] }).then(() => undefined),
    );
    expect(watchMock.mock.calls[0]?.[1]).toEqual({ extraRoots: ["/r"] });
  });

  test("guarded roots reach the wiring only from a development entry (REQ-DEV-12)", async () => {
    await runProcess({ guardedRoots: ["/linked"] });
    expect((wireMock.mock.calls[0] as [unknown, unknown])[1]).toEqual({});
    wireMock.mockClear();
    await runProcess({ development: true, guardedRoots: ["/linked"] });
    expect((wireMock.mock.calls[0] as [unknown, unknown])[1]).toEqual({
      guardedRoots: ["/linked"],
    });
  });

  test("a child under watch ends the command on SIGTERM like the first SIGINT", async () => {
    let received: AbortSignal | undefined;
    runMock.mockImplementation(async (_argv, signal) => {
      received = signal;
      return 0;
    });
    process.env["MODULAR_CLI_WATCH_CHILD"] = "1";
    try {
      await runProcess();
    } finally {
      delete process.env["MODULAR_CLI_WATCH_CHILD"];
    }
    handlers["SIGTERM"]?.();
    expect(received?.aborted).toBe(true);
    expect(exitCodes).toEqual([0]);
  });

  test("outside the supervisor no SIGTERM handler is installed", async () => {
    await runProcess();
    expect(handlers["SIGTERM"]).toBeUndefined();
  });

  test("bin.ts knows nothing of the watch options", () => {
    const source = readFileSync(new URL("../bin.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/watch|extraRoots|guardedRoots/i);
  });
});
