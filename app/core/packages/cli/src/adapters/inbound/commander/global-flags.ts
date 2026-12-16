import type { GlobalFlags } from "../../../domain/global-flags.js";

export type { GlobalFlags };

export interface ExtractedFlags {
  readonly flags: GlobalFlags;
  /** What is left for the Commander program: the command path, its arguments and options, `-h` and `-V`. */
  readonly rest: readonly string[];
  /** A malformed global flag (for example `--theme` without a value). */
  readonly error?: string;
}

/**
 * Pulls the global flags out of argv wherever they appear, stopping at `--` (everything after it
 * belongs to the command). `-h/--help` and `-V/--version` stay for Commander.
 */
export const extractGlobalFlags = (argv: readonly string[]): ExtractedFlags => {
  let json = false;
  let noTui = false;
  let simulateTui = false;
  let verbose = false;
  let debugTelemetry = false;
  let theme: string | undefined;
  let error: string | undefined;
  const rest: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index]!;
    if (token === "--") {
      rest.push(...argv.slice(index));
      break;
    }
    if (token === "--json") json = true;
    else if (token === "--no-tui") noTui = true;
    else if (token === "--simulate-tui") simulateTui = true;
    else if (token === "--verbose") verbose = true;
    else if (token === "--debug-telemetry") debugTelemetry = true;
    else if (token === "--theme" || token.startsWith("--theme=")) {
      const inline = token.startsWith("--theme=") ? token.slice("--theme=".length) : undefined;
      const value = inline ?? argv[index + 1];
      if (value === undefined || value === "" || (inline === undefined && value.startsWith("-"))) {
        error ??= "A opção --theme requer um valor.";
      } else {
        theme = value;
        if (inline === undefined) index += 1;
      }
    } else rest.push(token);
  }
  return {
    flags: {
      json,
      noTui,
      simulateTui,
      verbose,
      debugTelemetry,
      ...(theme === undefined ? {} : { theme }),
    },
    rest,
    ...(error === undefined ? {} : { error }),
  };
};
