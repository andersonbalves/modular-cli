import type { StandardSchemaV1 } from "@standard-schema/spec";
import { ResultAsync, err, ok, type Result } from "neverthrow";
import type { CliError } from "../errors/cli-error.js";
import { sdkErrors } from "../errors/error-codes.js";

const segment = (part: PropertyKey | StandardSchemaV1.PathSegment): string =>
  typeof part === "object" ? String(part.key) : String(part);

/** One issue as `path: message`, or just the message when the issue is at the root. */
export const formatIssue = (issue: StandardSchemaV1.Issue): string => {
  const path = (issue.path ?? []).map(segment).join(".");
  return path === "" ? issue.message : `${path}: ${issue.message}`;
};

const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as { then?: unknown }).then === "function";

const fromValidation = <S extends StandardSchemaV1>(
  validation: StandardSchemaV1.Result<StandardSchemaV1.InferOutput<S>>,
): Result<StandardSchemaV1.InferOutput<S>, CliError> => {
  if (typeof validation !== "object" || validation === null) {
    return err(sdkErrors.schemaValidatorCrashed());
  }
  if (validation.issues !== undefined) {
    return err(sdkErrors.schemaValidationFailed(validation.issues.map(formatIssue)));
  }
  return ok(validation.value);
};

/**
 * Decodes untrusted input with any Standard Schema validator without throwing (REQ-ERR-07).
 * A schema that validates asynchronously is a programming error here: use `decode`.
 */
export const decodeSync = <S extends StandardSchemaV1>(
  schema: S,
  input: unknown,
): Result<StandardSchemaV1.InferOutput<S>, CliError> => {
  try {
    const validation = schema["~standard"].validate(input);
    if (isThenable(validation)) {
      // Avoid an unhandled rejection from the promise we are discarding.
      validation.then(undefined, () => undefined);
      return err(sdkErrors.asyncSchemaInSyncParse());
    }
    return fromValidation<S>(validation);
  } catch (cause) {
    return err(sdkErrors.schemaValidatorCrashed(cause));
  }
};

/** Same as `decodeSync` for schemas that may validate asynchronously. A rejecting validator is a value too. */
export const decode = <S extends StandardSchemaV1>(
  schema: S,
  input: unknown,
): ResultAsync<StandardSchemaV1.InferOutput<S>, CliError> =>
  new ResultAsync(
    (async (): Promise<Result<StandardSchemaV1.InferOutput<S>, CliError>> => {
      try {
        return fromValidation<S>(await schema["~standard"].validate(input));
      } catch (cause) {
        return err(sdkErrors.schemaValidatorCrashed(cause));
      }
    })(),
  );
