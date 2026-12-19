import { spawn, type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import type { ProcessExit, ProcessHandle } from "@modular-cli/sdk";

export interface NodeProcessOptions {
  /** Absolute path of the file to run. */
  readonly file: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  /** Time between the termination signal and the forced kill, in ms. */
  readonly graceMs: number;
}

export type NodeProcessStart =
  | { readonly ok: true; readonly handle: ProcessHandle }
  | { readonly ok: false; readonly code: string | undefined };

const toHandle = (child: ChildProcess, graceMs: number): ProcessHandle => {
  const exited = new Promise<ProcessExit>((resolve) => {
    child.once("close", (code, signal) => resolve({ code, signal }));
  });
  let ended = false;
  void exited.then(() => {
    ended = true;
  });
  // The reader is created now, so no stderr line is lost before the consumer starts iterating.
  const lines = createInterface({ input: child.stderr!, crlfDelay: Infinity })[
    Symbol.asyncIterator
  ]();
  // A pipe that closed under us is not a failure of the host: the exit status tells the story.
  child.stdin!.on("error", () => undefined);
  let terminating = false;
  return {
    stdout: child.stdout!,
    stderrLines: { [Symbol.asyncIterator]: () => lines },
    write: (bytes) =>
      new Promise<void>((resolve, reject) => {
        child.stdin!.write(bytes, (error) => (error ? reject(error) : resolve()));
      }),
    end: () => {
      child.stdin!.end();
    },
    exited,
    kill: () => {
      if (ended || terminating) return;
      terminating = true;
      child.kill("SIGTERM");
      const timer = setTimeout(() => {
        if (!ended) child.kill("SIGKILL");
      }, graceMs);
      void exited.then(() => clearTimeout(timer));
    },
  };
};

/**
 * Starts a child process with piped standard streams, no shell and no console window. Resolves once the
 * process exists; a failure to start (a missing file, no permission) is reported by its error code.
 */
export const startNodeProcess = (options: NodeProcessOptions): Promise<NodeProcessStart> =>
  new Promise((resolve) => {
    const child = spawn(options.file, [...options.args], {
      cwd: options.cwd,
      env: options.env as NodeJS.ProcessEnv,
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
      shell: false,
    });
    child.once("error", (error) =>
      resolve({ ok: false, code: (error as NodeJS.ErrnoException).code }),
    );
    child.once("spawn", () => {
      child.on("error", () => undefined);
      resolve({ ok: true, handle: toHandle(child, options.graceMs) });
    });
  });
