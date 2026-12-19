import {
  err,
  errAsync,
  ok,
  ResultAsync,
  sdkErrors,
  type CliError,
  type ProcessExit,
  type ProcessHandle,
  type ProcessPort,
  type SpawnOptions,
} from "@modular-cli/sdk";
import {
  startNodeProcess,
  type NodeProcessOptions,
  type NodeProcessStart,
} from "../../../adapters/outbound/process/node-process.js";
import { resolveExecutable } from "../../../adapters/outbound/process/resolve-executable.js";
import type { Recorder } from "../../../adapters/outbound/telemetry/recorder.js";
import { authorizeSpawn } from "../../../domain/permissions/authorize-spawn.js";
import type { AddonScope } from "../../../domain/telemetry/span-record.js";

export interface RunProcessesDeps {
  /** The executables the addon may start: its effective `spawn` (REQ-POL-04). */
  readonly granted: readonly string[];
  /** The host environment, passed to the child as is. */
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly cwd: string;
  readonly recorder: Recorder;
  readonly scope: AddonScope;
  /**
   * Time between the termination signal and the forced kill, in ms.
   *
   * @defaultValue `2000`
   */
  readonly graceMs?: number;
  /** Starts the process; the default is Node's `child_process` without a shell. */
  readonly start?: (options: NodeProcessOptions) => Promise<NodeProcessStart>;
  readonly platform?: NodeJS.Platform;
}

export interface RunProcesses {
  readonly port: ProcessPort;
  /** Kills every process still running and waits until each is gone (REQ-PORT-12). */
  closeAll(): Promise<void>;
}

const NOT_FOUND_CODES = new Set(["ENOENT", "ENOTDIR"]);

/**
 * The `process` port of one command run: authorizes the name, finds the file, starts it, records a span
 * with the executable and the argument count (never the arguments), and keeps the process in a registry so
 * it ends with the command (REQ-PORT-11, REQ-PORT-12).
 */
export const createRunProcesses = (deps: RunProcessesDeps): RunProcesses => {
  const live = new Set<ProcessHandle>();
  const start = deps.start ?? startNodeProcess;
  const graceMs = deps.graceMs ?? 2000;

  const spawn = (
    executable: string,
    args: readonly string[],
    options?: SpawnOptions,
  ): ResultAsync<ProcessHandle, CliError> => {
    const decision = authorizeSpawn(deps.granted, executable, options?.path);
    if (!decision.ok) {
      deps.recorder.audit("security.spawn_denied", deps.scope, { executable }, executable);
      return errAsync(sdkErrors.capabilityDenied(executable));
    }
    return new ResultAsync(
      (async () => {
        const file =
          options?.path ??
          (await resolveExecutable(executable, {
            env: deps.env,
            ...(deps.platform === undefined ? {} : { platform: deps.platform }),
          }));
        if (file === undefined) return err(sdkErrors.executableNotFound(executable));
        const started = await start({
          file,
          args,
          cwd: options?.cwd ?? deps.cwd,
          env: deps.env,
          graceMs,
        });
        if (!started.ok) {
          return err(
            started.code !== undefined && NOT_FOUND_CODES.has(started.code)
              ? sdkErrors.executableNotFound(executable)
              : sdkErrors.agentStartFailed(executable, { code: started.code }),
          );
        }
        const handle = started.handle;
        const span = deps.recorder.openClientSpan(`spawn ${executable}`, {
          executable,
          argCount: args.length,
        });
        live.add(handle);
        void handle.exited.then((exit: ProcessExit) => {
          live.delete(handle);
          span?.end(
            { exitCode: exit.code ?? -1, ...(exit.signal === null ? {} : { signal: exit.signal }) },
            exit.code === 0 ? "ok" : "error",
          );
        });
        const signal = options?.signal;
        if (signal !== undefined) {
          if (signal.aborted) handle.kill();
          else signal.addEventListener("abort", () => handle.kill(), { once: true });
        }
        return ok(handle);
      })(),
    );
  };

  return {
    port: { spawn },
    closeAll: async () => {
      const running = [...live];
      for (const handle of running) handle.kill();
      await Promise.all(running.map((handle) => handle.exited));
    },
  };
};
