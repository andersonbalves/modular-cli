/** Facts about the current run that decide between headless and TUI mode (REQ-ADDON-06). */
export interface ExecutionEnv {
  /** Standard output is an interactive terminal. */
  readonly isTty: boolean;
  /** The run happens in a CI environment. */
  readonly isCi: boolean;
  /** `--json` was requested. */
  readonly jsonOutput: boolean;
  /** `--no-tui` or equivalent. */
  readonly forceNoTui: boolean;
  /** Test/acceptance switch: behave as if the user asked for the TUI. */
  readonly simulateTui: boolean;
}

/** How a command runs: `headless` returns a `Result`, `tui` opens its Ink view. */
export type ExecutionMode = "headless" | "tui";

/** Parsed command line as the host hands it to a command. */
export interface CommandInput {
  /** Positional arguments by name; a variadic argument is a list. */
  readonly args: Readonly<Record<string, string | readonly string[] | undefined>>;
  /** Options by long name, parsed to the declared type. */
  readonly options: Readonly<Record<string, string | number | boolean | undefined>>;
}
