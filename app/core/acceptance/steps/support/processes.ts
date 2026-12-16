import { spawn, type ChildProcess } from "node:child_process";
import { rm } from "node:fs/promises";
import { basename } from "node:path";
import { excerpt, secretsOf } from "./redact.ts";

/** Below the shortest step timeout, so a missing marker is reported with its diagnostic. */
const MARKER_TIMEOUT_MS = 20_000;
/** How long a killed child may keep its pipes open (a grandchild holding them) before they are cut. */
const PIPE_GRACE_MS = 1000;

export interface CliResult {
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;
  readonly stdout: string;
  readonly stderr: string;
}

export type Terminal =
  | { readonly kind: "closed"; readonly code: number | null; readonly signal: string | null }
  | { readonly kind: "spawn-error"; readonly reason: string };

export type Observation = "pending" | "matched" | "failed";

/** A captured marker wins over any later failure of the process. */
export const observe = (
  stderr: string,
  terminal: Terminal | undefined,
  marker: string,
): Observation => {
  if (stderr.includes(marker)) return "matched";
  return terminal === undefined ? "pending" : "failed";
};

export interface RunningCli {
  readonly child: ChildProcess;
  /** Rejects with a sanitized diagnostic when the executable could not be started. */
  readonly finished: Promise<CliResult>;
  /** Resolves once the child and its pipes are gone; never rejects. */
  readonly closed: Promise<void>;
  stderrContains(marker: string, timeoutMs?: number): Promise<void>;
  stop(): Promise<void>;
}

export interface StartOptions {
  /** Kills the child when it runs longer than this. */
  readonly timeoutMs?: number;
}

/** Runs one executable with a minimal environment and observes it until it is gone. */
const startCommand = (
  command: string,
  args: readonly string[],
  env: Readonly<Record<string, string>>,
  options: StartOptions,
): RunningCli => {
  const childEnv = {
    PATH: process.env["PATH"] ?? "",
    HOME: process.env["HOME"] ?? "",
    ...env,
  };
  const child = spawn(command, [...args], {
    env: childEnv,
    stdio: ["ignore", "pipe", "pipe"],
    killSignal: "SIGKILL",
    ...(options.timeoutMs === undefined ? {} : { timeout: options.timeoutMs }),
  });
  const secrets = secretsOf(args, childEnv);
  let stdout = "";
  let stderr = "";
  let terminal: Terminal | undefined;
  const waiters = new Set<() => void>();
  const notify = () => {
    for (const check of waiters) check();
  };

  // Never carries the arguments or the environment of the launch (REQ-DEV-10).
  const diagnostic = (problem: string): Error => {
    const status =
      terminal?.kind === "closed"
        ? `code=${terminal.code} signal=${terminal.signal}`
        : "em execução";
    return new Error(
      [
        `${basename(command)}: ${problem} (${status})`,
        `stderr: ${excerpt(stderr, secrets)}`,
        `stdout: ${excerpt(stdout, secrets)}`,
      ].join("\n"),
    );
  };

  const failure = (): Error =>
    diagnostic(
      terminal?.kind === "spawn-error"
        ? `não pôde ser iniciado (${terminal.reason})`
        : "encerrou sem o marcador esperado",
    );

  // Decodes across chunks, so a multibyte character split between two of them survives.
  child.stdout?.setEncoding("utf8").on("data", (chunk: string) => (stdout += chunk));
  child.stderr?.setEncoding("utf8").on("data", (chunk: string) => {
    stderr += chunk;
    notify();
  });

  const { promise: finished, resolve, reject } = Promise.withResolvers<CliResult>();
  const { promise: closed, resolve: markClosed } = Promise.withResolvers<void>();
  const settle = (next: Terminal) => {
    if (terminal !== undefined) return;
    terminal = next;
    notify();
    if (next.kind === "closed") {
      resolve({ code: next.code, signal: next.signal as NodeJS.Signals | null, stdout, stderr });
    } else {
      reject(failure());
    }
    markClosed();
  };
  child.on("error", (error: NodeJS.ErrnoException) => {
    // Without a pid nothing was started; other errors (such as a failed kill) are not terminal.
    if (child.pid === undefined) settle({ kind: "spawn-error", reason: error.code ?? error.name });
  });
  child.on("close", (code, signal) => settle({ kind: "closed", code, signal }));
  // A launch nobody awaits must not become an unhandled rejection.
  finished.catch(() => undefined);

  return {
    child,
    finished,
    closed,
    stderrContains: (marker, timeoutMs = MARKER_TIMEOUT_MS) =>
      new Promise<void>((done, fail) => {
        let timer: NodeJS.Timeout | undefined;
        const end = (error?: Error) => {
          clearTimeout(timer);
          waiters.delete(check);
          if (error === undefined) done();
          else fail(error);
        };
        const check = () => {
          const seen = observe(stderr, terminal, marker);
          if (seen === "matched") end();
          if (seen === "failed") end(failure());
        };
        waiters.add(check);
        timer = setTimeout(
          () => end(diagnostic(`o marcador não apareceu em ${timeoutMs} ms`)),
          timeoutMs,
        );
        check();
      }),
    async stop() {
      if (terminal !== undefined) return;
      child.kill("SIGKILL");
      const grace = setTimeout(() => {
        child.stdout?.destroy();
        child.stderr?.destroy();
      }, PIPE_GRACE_MS);
      await closed;
      clearTimeout(grace);
    },
  };
};

/** Every process one scenario starts, so that none outlives it. */
export interface ProcessScope {
  start(
    command: string,
    args: readonly string[],
    env: Readonly<Record<string, string>>,
    options?: StartOptions,
  ): RunningCli;
  /** Kills what is still alive and waits for all of it to close. Safe to repeat. */
  dispose(): Promise<void>;
  /** How each started process ended; meaningful after `dispose`. */
  exits(): Promise<readonly Pick<CliResult, "code" | "signal">[]>;
}

export const createProcessScope = (): ProcessScope => {
  const running: RunningCli[] = [];
  let disposal: Promise<void> | undefined;
  return {
    start(command, args, env, options = {}) {
      if (disposal !== undefined) throw new Error("O cenário já foi encerrado.");
      const started = startCommand(command, args, env, options);
      running.push(started);
      return started;
    },
    dispose() {
      disposal ??= Promise.all(running.map((entry) => entry.stop())).then(() => undefined);
      return disposal;
    },
    async exits() {
      const ended = await Promise.all(
        running.map(({ finished }) =>
          finished.then(
            ({ code, signal }) => [{ code, signal }],
            () => [],
          ),
        ),
      );
      return ended.flat();
    },
  };
};

/** Removes the scenario directories only after every process that might write to them is gone. */
export const disposeScenario = async (
  scope: ProcessScope,
  directories: readonly (string | undefined)[],
): Promise<void> => {
  await scope.dispose();
  await Promise.all(
    directories.map((directory) =>
      // The CLI's detached telemetry worker is not in the scope and may still be writing.
      directory === undefined
        ? undefined
        : rm(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }),
    ),
  );
};
