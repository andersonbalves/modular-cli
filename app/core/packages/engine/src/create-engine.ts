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
import type { ResultAsync, CliError } from "@modular-cli/sdk";

/** Every effect the engine performs arrives through these ports; the engine never reaches for `process`. */
export type EngineDeps = BootDeps & RunCommandDeps;

export interface Engine {
  /** Stage 1: the command tree and everything known without running addon code. */
  boot(input: BootInput): ResultAsync<BootResult, CliError>;
  /** Stage 2: run one selected command. Never rejects. */
  runCommand(input: RunCommandInput): Promise<RunOutcome>;
}

export const createEngine = (deps: EngineDeps): Engine => ({
  boot: (input) => boot(deps, input),
  runCommand: (input) => runCommand(deps, input),
});
