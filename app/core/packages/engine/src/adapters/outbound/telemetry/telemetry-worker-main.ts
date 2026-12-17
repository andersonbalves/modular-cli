import { hostname } from "node:os";
import { homePathsOf } from "../../../domain/home/cli-home-layout.js";
import { runTelemetryWorker, type TelemetryWorkerResult } from "./telemetry-worker.js";

/**
 * Body of the worker process: `[cli home, endpoint]` from argv. Never throws; a bad invocation or
 * an unexpected failure just ends the worker, because nobody is watching its output.
 */
export const telemetryWorkerMain = async (
  argv: readonly string[],
): Promise<TelemetryWorkerResult | undefined> => {
  const [home, endpoint] = argv;
  if (home === undefined || endpoint === undefined) return undefined;
  const paths = homePathsOf(home);
  try {
    return await runTelemetryWorker({
      outboxDir: paths.outboxDir,
      locksDir: paths.locksDir,
      endpoint,
      fetch,
      now: () => Date.now(),
      sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
      lockMetadata: {
        pid: process.pid,
        hostname: hostname(),
        startedAt: new Date().toISOString(),
        command: "telemetry-worker",
      },
    });
  } catch {
    return undefined;
  }
};
