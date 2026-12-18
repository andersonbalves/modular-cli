import type { CommandInput, ExecutionEnv, ExecutionMode } from "./execution-env.js";

export type ModeResolver = (input: CommandInput, env: ExecutionEnv) => ExecutionMode;

/** The TUI can open only on an interactive terminal, outside CI, without `--json` or `--no-tui`. */
export const canOpenTui = (env: ExecutionEnv): boolean =>
  env.isTty && !env.isCi && !env.jsonOutput && !env.forceNoTui;

const isMissing = (value: unknown): boolean =>
  value === undefined || value === "" || (Array.isArray(value) && value.length === 0);

/** Opens the TUI when any of the named positional arguments is missing. */
export const tuiWhenMissingArgs =
  (argNames: readonly string[]): ModeResolver =>
  (input, env) =>
    canOpenTui(env) && (env.simulateTui || argNames.some((name) => isMissing(input.args[name])))
      ? "tui"
      : "headless";

/** Opens the TUI when the boolean option `flag` (without the dashes) is set. */
export const tuiWhenFlag =
  (flag: string): ModeResolver =>
  (input, env) =>
    canOpenTui(env) && (env.simulateTui || input.options[flag] === true) ? "tui" : "headless";

/** Opens the TUI whenever it can open. */
export const tuiWhenInteractive: ModeResolver = (_input, env) =>
  canOpenTui(env) ? "tui" : "headless";

/**
 * The mode the host runs a command in. A command without `loadHeadless` is view-only and resolves to
 * `tui`, even where the TUI cannot open: the host then fails it with `TUI_REQUIRED` (REQ-CMD-05).
 * Otherwise, without `resolveMode` or `loadTui` a command is headless, and a resolver can never force
 * the TUI where it cannot open.
 */
export const resolveExecutionMode = (
  command: {
    readonly resolveMode?: ModeResolver | undefined;
    readonly loadHeadless?: unknown;
    readonly loadTui?: unknown;
  },
  input: CommandInput,
  env: ExecutionEnv,
): ExecutionMode => {
  if (command.loadHeadless === undefined) return "tui";
  if (command.resolveMode === undefined || command.loadTui === undefined) return "headless";
  return command.resolveMode(input, env) === "tui" && canOpenTui(env) ? "tui" : "headless";
};
