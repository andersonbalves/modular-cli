/** Facts about the current run that decide between headless and TUI mode (REQ-ADDON-06). */
export interface ExecutionEnv {
  readonly isTty: boolean;
  readonly isCi: boolean;
  /** `--json` was requested. */
  readonly jsonOutput: boolean;
  /** `--no-tui` or equivalent. */
  readonly forceNoTui: boolean;
  /** Test/acceptance switch: behave as if the user asked for the TUI. */
  readonly simulateTui: boolean;
}

export type ExecutionMode = "headless" | "tui";

/** Parsed command line as the host hands it to a command. */
export interface CommandInput {
  readonly args: Readonly<Record<string, string | readonly string[] | undefined>>;
  readonly options: Readonly<Record<string, string | number | boolean | undefined>>;
}
