import {
  parseDevDirectories,
  engineErrors,
  type CommandNode,
  type Engine,
  type BootResult,
} from "@modular-cli/engine";
import {
  canOpenTui,
  err,
  exitCodeOfOutcome,
  type CliError,
  type ExecutionEnv,
} from "@modular-cli/sdk";
import {
  groupHelp,
  parseProgram,
  type ProgramConfig,
} from "../adapters/inbound/commander/build-program.js";
import {
  extractGlobalFlags,
  type GlobalFlags,
} from "../adapters/inbound/commander/global-flags.js";
import { writeOutcome, type Writers } from "../adapters/outbound/write-output.js";
import { computeExecutionEnv } from "../domain/execution-env.js";
import { renderWarning } from "../domain/render-human.js";

/** What the shell hands the group selector TUI (loaded lazily by the caller of `createCli`). */
export interface GroupSelectorRequest {
  readonly path: readonly string[];
  readonly tree: readonly CommandNode[];
  readonly theme: string;
  /** Runs the chosen command path through the normal headless/TUI flow; resolves with its exit code. */
  readonly runPath: (path: readonly string[]) => Promise<number>;
}

export interface CliRuntime {
  readonly engine: Engine;
  readonly version: string;
  readonly writers: Writers;
  readonly stdinIsTty: boolean;
  readonly stdoutIsTty: boolean;
  /** The process environment, read once by `bin.ts`. */
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly cwd: string;
  readonly platform: string;
  /** Opens the root/group selector TUI. Absent when no TUI is available. */
  readonly openGroupSelector?: (request: GroupSelectorRequest) => Promise<number>;
}

const hostFailure = (writers: Writers, json: boolean, error: CliError): number => {
  writeOutcome(writers, err(error), "host", json);
  return exitCodeOfOutcome(err(error));
};

/**
 * The whole CLI as one function of argv (design D1, D9): extract global flags, boot, parse, run,
 * write, and return the exit code. Never throws: an unexpected failure is a host failure (REQ-EXEC-07).
 */
export const createCli = (runtime: CliRuntime) => ({
  run: async (argv: readonly string[], signal: AbortSignal): Promise<number> => {
    const extracted = extractGlobalFlags(argv);
    const flags: GlobalFlags = extracted.flags;
    try {
      if (extracted.error !== undefined) {
        return hostFailure(runtime.writers, flags.json, engineErrors.invalidUsage(extracted.error));
      }
      const env = computeExecutionEnv(
        {
          stdinIsTty: runtime.stdinIsTty,
          stdoutIsTty: runtime.stdoutIsTty,
          ci: runtime.env["CI"],
        },
        flags,
      );
      const booted = await runtime.engine.boot({
        cliVersion: runtime.version,
        platform: runtime.platform,
        devDirectories: parseDevDirectories(runtime.env["MODULAR_CLI_DEV_ADDONS"], runtime.cwd),
        rebuildCache: runtime.env["MODULAR_CLI_REBUILD_CACHE"] === "1",
      });
      if (booted.isErr()) return hostFailure(runtime.writers, flags.json, booted.error);
      const boot = booted.value;
      // Warnings never go to stdout, so `--json` keeps exactly one document there (REQ-CMD-07).
      for (const warning of boot.warnings) runtime.writers.stderr(renderWarning(warning));

      const config: ProgramConfig = {
        version: runtime.version,
        tree: boot.tree,
        write: { out: runtime.writers.stdout, err: runtime.writers.stderr },
      };
      const theme = flags.theme ?? boot.settings.theme;
      const execute = (parsed: Awaited<ReturnType<typeof parseProgram>>, flagsOfRun: GlobalFlags) =>
        runParsed(runtime, config, boot, parsed, env, flagsOfRun, theme, signal);

      const parsed = await parseProgram(config, extracted.rest);
      if (parsed.kind === "group") {
        return await runGroup(runtime, config, boot, parsed.path, env, theme, async (path) => {
          const nested = await parseProgram(config, path);
          return execute(nested, flags);
        });
      }
      return await execute(parsed, flags);
    } catch (cause) {
      return hostFailure(runtime.writers, flags.json, engineErrors.hostFailure(cause));
    }
  },
});

const runParsed = async (
  runtime: CliRuntime,
  config: ProgramConfig,
  boot: BootResult,
  parsed: Awaited<ReturnType<typeof parseProgram>>,
  env: ExecutionEnv,
  flags: GlobalFlags,
  theme: string,
  signal: AbortSignal,
): Promise<number> => {
  switch (parsed.kind) {
    case "exit":
      return parsed.exitCode;
    case "usage-error":
      return hostFailure(runtime.writers, flags.json, engineErrors.invalidUsage(parsed.message));
    case "group":
      await groupHelp(config, parsed.path);
      return 0;
    case "command": {
      const outcome = await runtime.engine.runCommand({
        boot,
        source: parsed.bound.source,
        commandPath: parsed.path,
        commandInput: parsed.input,
        env,
        verbose: flags.verbose,
        theme,
        signal,
      });
      if (outcome.kind === "output") {
        writeOutcome(runtime.writers, outcome.result, outcome.source, flags.json);
      }
      return outcome.exitCode;
    }
  }
};

/** The root or a group without a handler (REQ-CMD-04): selector TUI when interactive, help otherwise. */
const runGroup = async (
  runtime: CliRuntime,
  config: ProgramConfig,
  boot: BootResult,
  path: readonly string[],
  env: ExecutionEnv,
  theme: string,
  runPath: (path: readonly string[]) => Promise<number>,
): Promise<number> => {
  if (runtime.openGroupSelector !== undefined && canOpenTui(env)) {
    return runtime.openGroupSelector({ path, tree: boot.tree, theme, runPath });
  }
  await groupHelp(config, path);
  return 0;
};
