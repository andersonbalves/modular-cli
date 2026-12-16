import { cliError } from "@modular-cli/sdk";
import type { CleanupFailure } from "./abort-prepared.js";

/** An unexpected throw in a write, with any cleanup step that failed reported apart. */
export const unexpectedFailure = (
  message: string,
  cause: unknown,
  failures?: readonly CleanupFailure[],
) =>
  cliError.internal("UNEXPECTED_FAILURE", message, {
    cause,
    ...(failures === undefined || failures.length === 0
      ? {}
      : { details: { cleanupFailures: failures.join(", ") } }),
  });
