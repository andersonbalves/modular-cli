import {
  boot,
  type BootDeps,
  type BootInput,
  type BootResult,
} from "./application/boot/boot.flow.js";
import {
  runCommand,
  type RunCommandDeps,
  type RunCommandInput,
  type RunOutcome,
} from "./application/run-command/run-command.flow.js";
import type {
  HostQueryDeps,
  HostQueryInput,
} from "./application/diagnostics/query/diagnostics-query.flow.js";
import type {
  FlushResult,
  FlushTelemetryDeps,
} from "./application/telemetry/flush-telemetry.flow.js";
import { ResultAsync, type CliError, type HeadlessOutput } from "@modular-cli/sdk";

/** Every effect the engine performs arrives through these ports; the engine never reaches for `process`. */
export type EngineDeps = BootDeps &
  Omit<RunCommandDeps, "queries"> &
  FlushTelemetryDeps &
  HostQueryDeps;

export interface Engine {
  /** Stage 1: the command tree and everything known without running addon code. */
  boot(input: BootInput): ResultAsync<BootResult, CliError>;
  /** Read-only facts, without booting (REQ-DIAG-01, 02). */
  hostQuery(input: HostQueryInput): ResultAsync<HeadlessOutput, CliError>;
  /** Stage 2: run one selected command. Never rejects. */
  runCommand(input: RunCommandInput): Promise<RunOutcome>;
  /**
   * End of the execution, after the output was written: persists what the run recorded to the
   * outbox (REQ-TEL-01). Never rejects and never changes the outcome.
   */
  flushTelemetry(boot: BootResult, options?: { readonly debug: boolean }): Promise<FlushResult>;
}

export const createEngine = (deps: EngineDeps): Engine => {
  // Loaded only when a query runs: the projections stay off the boot path.
  const hostQuery = (input: HostQueryInput) =>
    new ResultAsync<HeadlessOutput, CliError>(
      import("./application/diagnostics/query/diagnostics-query.flow.js").then((flow) =>
        flow.hostQuery(deps, input),
      ),
    );
  const queries = (cliVersion: string) => ({
    run: (query: HostQueryInput["query"]) => hostQuery({ query, cliVersion }),
  });
  return {
    boot: (input) => boot(deps, input),
    hostQuery,
    runCommand: (input) => runCommand({ ...deps, queries }, input),
    // Loaded at exit, only when called: the sanitizer and serializer stay off the boot path.
    flushTelemetry: async (boot, options) =>
      (await import("./application/telemetry/flush-telemetry.flow.js")).flushTelemetry(deps, {
        cliVersion: boot.cliVersion,
        usageEnabled: boot.settings.telemetryEnabled,
        telemetry: boot.policy.telemetry,
        debug: options?.debug ?? false,
      }),
  };
};
