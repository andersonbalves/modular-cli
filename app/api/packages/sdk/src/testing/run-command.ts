import { err, type Result } from "neverthrow";
import type { CliError } from "../domain/errors/cli-error.js";
import { sdkErrors } from "../domain/errors/error-codes.js";
import type { CommandDefinition } from "../domain/manifest/command-definition.js";
import type { CommandInput } from "../domain/execution/execution-env.js";
import type { HeadlessOutput } from "../domain/execution/headless-output.js";
import type { HeadlessContext } from "../domain/ports/headless-context.js";

const isResult = (value: unknown): value is Result<HeadlessOutput, CliError> =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { isOk?: unknown }).isOk === "function" &&
  typeof (value as { isErr?: unknown }).isErr === "function";

const EMPTY_INPUT: CommandInput = { args: {}, options: {} };

/**
 * Runs a command's lazy `loadHeadless` and handler without the engine (REQ-TKIT-06). Mirrors the host
 * safety net: a throw or rejection becomes `INTERNAL/UNEXPECTED_FAILURE` with the thrown value as cause.
 * A view-only command has nothing to run headless and fails with `VALIDATION/TUI_REQUIRED`, as the host does.
 */
export const runCommand = async (
  command: Pick<CommandDefinition, "loadHeadless"> & Partial<Pick<CommandDefinition, "path">>,
  context: HeadlessContext,
  input: CommandInput = EMPTY_INPUT,
): Promise<Result<HeadlessOutput, CliError>> => {
  if (command.loadHeadless === undefined) {
    return err(sdkErrors.tuiRequired((command.path ?? [context.addonId]).join(" ")));
  }
  try {
    const module = await command.loadHeadless();
    const outcome = await module.execute(input, context);
    return isResult(outcome)
      ? outcome
      : err(
          sdkErrors.unexpectedFailure(
            context.addonId,
            new TypeError("handler did not return a Result"),
          ),
        );
  } catch (cause) {
    return err(sdkErrors.unexpectedFailure(context.addonId, cause));
  }
};
