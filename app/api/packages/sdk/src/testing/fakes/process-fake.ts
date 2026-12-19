import { errAsync, okAsync, type ResultAsync } from "neverthrow";
import type { CliError } from "../../domain/errors/cli-error.js";
import { sdkErrors } from "../../domain/errors/error-codes.js";
import type {
  ProcessExit,
  ProcessHandle,
  ProcessPort,
  SpawnOptions,
} from "../../domain/ports/process-port.js";

/** What the script of a simulated process can do while it runs. */
export interface ScriptedProcessIo {
  stdout(data: string | Uint8Array): void;
  stderr(line: string): void;
  /** Ends the process with this exit code. */
  exit(code: number): void;
}

/** A simulated process (REQ-TKIT-11). */
export interface ScriptedProcess {
  /** Written to stdout as soon as the process starts. */
  readonly stdout?: readonly (string | Uint8Array)[];
  /** Written to stderr as soon as the process starts, one line each. */
  readonly stderr?: readonly string[];
  /** Called with every chunk written to stdin; may answer through `io`. */
  readonly onStdin?: (bytes: Uint8Array, io: ScriptedProcessIo) => void;
  /** Ends the process right after the initial output. Without it, the process ends when stdin closes. */
  readonly exit?: { readonly code: number };
  /** Makes `spawn` fail instead of starting. */
  readonly failure?: "executableNotFound";
}

export type ProcessHandler = (
  executable: string,
  args: readonly string[],
  options: SpawnOptions,
) => ScriptedProcess;

/** One simulated spawn; `killed` turns true once the addon, the signal or the end of the run kills it. */
export interface ProcessCapture {
  readonly executable: string;
  readonly args: readonly string[];
  killed: boolean;
}

export interface ProcessFakeOptions {
  /** Granted executable names; `"*"` allows any. */
  readonly granted: readonly string[];
  readonly handler: ProcessHandler | undefined;
}

interface Queue<T> {
  push(value: T): void;
  close(): void;
  readonly iterable: AsyncIterable<T>;
}

const createQueue = <T>(): Queue<T> => {
  const items: T[] = [];
  let closed = false;
  let wake: (() => void) | undefined;
  const notify = (): void => {
    wake?.();
    wake = undefined;
  };
  return {
    push: (value) => {
      if (closed) return;
      items.push(value);
      notify();
    },
    close: () => {
      closed = true;
      notify();
    },
    iterable: {
      async *[Symbol.asyncIterator]() {
        for (;;) {
          const next = items.shift();
          if (next !== undefined) {
            yield next;
          } else if (closed) {
            return;
          } else {
            await new Promise<void>((resolve) => {
              wake = resolve;
            });
          }
        }
      },
    },
  };
};

const encoder = new TextEncoder();
const bytesOf = (data: string | Uint8Array): Uint8Array =>
  typeof data === "string" ? encoder.encode(data) : data;

const fileNameOf = (path: string): string => path.split(/[\\/]/).at(-1) ?? path;

/** In-memory `ProcessPort`: grants, scripted processes and kill recording follow REQ-PORT-11 and REQ-TKIT-11. */
export const createProcessFake = (
  options: ProcessFakeOptions,
  captures: ProcessCapture[],
): ProcessPort => ({
  spawn: (
    executable: string,
    args: readonly string[],
    spawnOptions: SpawnOptions = {},
  ): ResultAsync<ProcessHandle, CliError> => {
    const allowed = options.granted.includes("*") || options.granted.includes(executable);
    const nameMatches =
      spawnOptions.path === undefined || fileNameOf(spawnOptions.path) === executable;
    if (!allowed || !nameMatches) return errAsync(sdkErrors.capabilityDenied(executable));
    if (options.handler === undefined) return errAsync(sdkErrors.executableNotFound(executable));
    const script = options.handler(executable, args, spawnOptions);
    if (script.failure === "executableNotFound") {
      return errAsync(sdkErrors.executableNotFound(executable));
    }

    const capture: ProcessCapture = { executable, args: [...args], killed: false };
    captures.push(capture);
    const stdout = createQueue<Uint8Array>();
    const stderr = createQueue<string>();
    let finish: (exit: ProcessExit) => void = () => undefined;
    let ended = false;
    const exited = new Promise<ProcessExit>((resolve) => {
      finish = resolve;
    });
    const end = (exit: ProcessExit): void => {
      if (ended) return;
      ended = true;
      stdout.close();
      stderr.close();
      finish(exit);
    };
    const io: ScriptedProcessIo = {
      stdout: (data) => stdout.push(bytesOf(data)),
      stderr: (line) => stderr.push(line),
      exit: (code) => end({ code, signal: null }),
    };
    for (const chunk of script.stdout ?? []) io.stdout(chunk);
    for (const line of script.stderr ?? []) io.stderr(line);
    if (script.exit !== undefined) io.exit(script.exit.code);

    const kill = (): void => {
      if (ended) return;
      capture.killed = true;
      end({ code: null, signal: "SIGTERM" });
    };
    spawnOptions.signal?.addEventListener("abort", kill, { once: true });

    return okAsync({
      stdout: stdout.iterable,
      stderrLines: stderr.iterable,
      write: (bytes) => {
        if (!ended) script.onStdin?.(bytes, io);
        return Promise.resolve();
      },
      end: () => io.exit(0),
      exited,
      kill,
    });
  },
});
