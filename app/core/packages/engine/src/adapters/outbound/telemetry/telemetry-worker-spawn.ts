import { spawn as nodeSpawn } from "node:child_process";
import { hostname } from "node:os";
import { join } from "node:path";
import { cliError, err, ok, type CliError, type Result, ResultAsync } from "@modular-cli/sdk";
import type { TelemetryWorkerPort } from "../../../ports.js";
import { takeLock, type FilesystemSafetyCheck } from "../filesystem/lock-file.js";
import { WORKER_LOCK } from "./telemetry-worker.js";

export interface WorkerSpawnerOptions {
  readonly homeRoot: string;
  readonly locksDir: string;
  /** Path of the worker entry (`telemetry-worker-entry.js`); resolved when a worker is actually needed. */
  readonly entry: () => string;
  /** The Node.js binary that runs the CLI (the bundled runtime). */
  readonly nodePath: string;
  readonly filesystemSafe?: FilesystemSafetyCheck;
  readonly spawn?: typeof nodeSpawn;
}

const unavailable = (cause: unknown): CliError =>
  cliError.internal(
    "TELEMETRY_WORKER_UNAVAILABLE",
    "Não foi possível iniciar o worker de telemetria.",
    {
      cause,
    },
  );

/** Whether another process holds the worker lock; probes with a shared lock so nothing is written. */
const workerIsRunning = async (
  options: WorkerSpawnerOptions,
): Promise<Result<boolean, CliError>> => {
  const probe = await takeLock(
    join(options.locksDir, WORKER_LOCK),
    { pid: process.pid, hostname: hostname(), startedAt: "", command: "telemetry-probe" },
    {
      shared: true,
      ...(options.filesystemSafe === undefined ? {} : { filesystemSafe: options.filesystemSafe }),
    },
  );
  if (probe.isOk()) {
    await probe.value.release();
    return ok(false);
  }
  return probe.error.code === "OPERATION_IN_PROGRESS" ? ok(true) : err(probe.error);
};

/**
 * Starts the detached telemetry worker when none holds the lock (REQ-TEL-06). The child has no
 * stdio, runs from the CLI home and is unref'd, so the command never waits for it. Two executions
 * racing may both spawn; the worker itself exits when it finds the lock taken.
 */
export const createWorkerSpawner = (options: WorkerSpawnerOptions): TelemetryWorkerPort => ({
  ensureRunning: (endpoint) =>
    ResultAsync.fromPromise(
      (async (): Promise<"started" | "running"> => {
        const running = await workerIsRunning(options);
        if (running.isErr()) throw running.error;
        if (running.value) return "running";
        const child = (options.spawn ?? nodeSpawn)(
          options.nodePath,
          [options.entry(), options.homeRoot, endpoint],
          { detached: true, stdio: "ignore", windowsHide: true, cwd: options.homeRoot },
        );
        child.on("error", () => undefined);
        child.unref();
        return "started";
      })(),
      unavailable,
    ),
});
