import type { ExecutionEnv } from "@modular-cli/sdk";
import type { GlobalFlags } from "./global-flags.js";

export interface EnvFacts {
  readonly stdinIsTty: boolean;
  readonly stdoutIsTty: boolean;
  /** Raw value of the `CI` environment variable. */
  readonly ci: string | undefined;
}

/** `CI` counts as set unless it is empty, `false` or `0` (REQ-CMD-05). */
export const isCiValue = (value: string | undefined): boolean => {
  if (value === undefined) return false;
  const normalized = value.trim().toLowerCase();
  return normalized !== "" && normalized !== "false" && normalized !== "0";
};

/** Pure: the facts that decide headless versus TUI for this run (REQ-CMD-05). */
export const computeExecutionEnv = (facts: EnvFacts, flags: GlobalFlags): ExecutionEnv => ({
  // `--simulate-tui` stands in for a terminal so tests and acceptance can reach the TUI without one.
  isTty: flags.simulateTui || (facts.stdinIsTty && facts.stdoutIsTty),
  isCi: isCiValue(facts.ci),
  jsonOutput: flags.json,
  forceNoTui: flags.noTui,
  simulateTui: flags.simulateTui,
});
