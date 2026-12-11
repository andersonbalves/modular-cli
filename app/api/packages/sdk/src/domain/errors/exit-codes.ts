import { EXIT_CODES, type CliErrorCategory } from "./categories.js";
import type { CliError } from "./cli-error.js";

export const exitCodeOfCategory = (category: CliErrorCategory): number => EXIT_CODES[category];

/** Total over the category: every `CliError` maps to exactly one non-zero exit code (REQ-ERR-02). */
export const exitCodeOf = (error: Pick<CliError, "category">): number =>
  exitCodeOfCategory(error.category);
