import {
  parseDevDirectories,
  engineErrors,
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
import type { GroupSelectorRequest } from "../domain/group-selector.js";
import { hostQueryOf } from "../domain/host-query.js";
import { computeExecutionEnv } from "../domain/execution-env.js";
import { presentationOf } from "../domain/presentation-of.js";
import { renderWarning, type Presentation } from "../domain/render-human.js";

export type { GroupSelectorRequest };

export interface CliRuntime {
  readonly engine: Engine;
  readonly version: string;
  readonly sdkVersion: string;
  readonly writers: Writers;
  readonly stdinIsTty: boolean;
  readonly stdoutIsTty: boolean;
  /** `process.stdout.columns` and `getColorDepth()`: how human output is laid out and colored (REQ-PRES-04). */
  readonly stdoutColumns?: number;
  readonly stdoutColorDepth?: number;
  /** The process environment, read once by `bin.ts`. */
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly cwd: string;
  readonly platform: string;
  /** Opens the root/group selector TUI. Absent when no TUI is available. */
  readonly openGroupSelector?: (request: GroupSelectorRequest) => Promise<number>;
}

const presentationFor = (runtime: CliRuntime, theme?: string): Presentation =>
  presentationOf(
    {
      stdoutIsTty: runtime.stdoutIsTty,
      noColor: runtime.env["NO_COLOR"],
      colorDepth: runtime.stdoutColorDepth,
      columns: runtime.stdoutColumns,
    },
    theme,
  );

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
      // Before the boot: a diagnosis must not create, repair or import anything (REQ-DIAG-01).
      const route = hostQueryOf(extracted.rest);
      if (route.kind === "usage-error") {
        return hostFailure(runtime.writers, flags.json, engineErrors.invalidUsage(route.message));
      }
      if (route.kind === "query") {
        const result = await runtime.engine.hostQuery({
          query: route.query,
          cliVersion: runtime.version,
        });
        writeOutcome(
          runtime.writers,
          result,
          "host",
          flags.json,
          presentationFor(runtime, flags.theme),
        );
        return exitCodeOfOutcome(result);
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
        sdkVersion: runtime.sdkVersion,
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
      let exitCode: number;
      if (parsed.kind === "group") {
        exitCode = await runGroup(runtime, config, boot, parsed.path, env, theme, async (path) => {
          const nested = await parseProgram(config, path);
          return execute(nested, flags);
        });
      } else exitCode = await execute(parsed, flags);
      await flushTelemetry(runtime, boot, flags);
      return exitCode;
    } catch (cause) {
      return hostFailure(runtime.writers, flags.json, engineErrors.hostFailure(cause));
    }
  },
});

/**
 * Persists the execution's telemetry once the output is out (REQ-TEL-01). It never changes the exit
 * code or stdout; a failure is a stderr warning only with `--verbose`.
 */
const flushTelemetry = async (
  runtime: CliRuntime,
  boot: BootResult,
  flags: GlobalFlags,
): Promise<void> => {
  try {
    const result = await runtime.engine.flushTelemetry(boot, { debug: flags.debugTelemetry });
    if (result.kind === "failed" && flags.verbose) {
      runtime.writers.stderr(
        renderWarning({ code: "TELEMETRY_UNAVAILABLE", message: result.warning }),
      );
    }
  } catch {
    // Telemetry never changes a command's outcome.
  }
};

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
        writeOutcome(
          runtime.writers,
          outcome.result,
          outcome.source,
          flags.json,
          presentationFor(runtime, theme),
        );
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
