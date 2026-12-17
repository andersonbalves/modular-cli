// Entry of the detached telemetry worker: `node telemetry-worker.js <cli home> <endpoint>`.
// Spawned by the CLI with no stdio; never imported by the CLI process (ADR 0005).
import { telemetryWorkerMain } from "./telemetry-worker-main.js";

await telemetryWorkerMain(process.argv.slice(2));
process.exit(0);
