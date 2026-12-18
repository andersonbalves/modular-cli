import {
  decodeBlocks,
  err,
  isCliError,
  ok,
  sdkErrors,
  type CliError,
  type HeadlessOutput,
  type Result,
} from "@modular-cli/sdk";

export type AuditName = "addon.throw_violation" | "command.unhandled_crash";

export interface NormalizedOutcome {
  readonly result: Result<HeadlessOutput, CliError>;
  /** Set when the addon broke the contract: recorded immediately as an audit event (REQ-EXEC-06). */
  readonly audit?: AuditName;
}

interface ResultLike {
  readonly isOk: () => boolean;
  readonly isErr: () => boolean;
  readonly value?: unknown;
  readonly error?: unknown;
}

/** Duck typing: an addon may bundle its own copy of the Result library, so `instanceof` cannot be used. */
const isResultLike = (value: unknown): value is ResultLike =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as ResultLike).isOk === "function" &&
  typeof (value as ResultLike).isErr === "function";

const isHeadlessOutput = (value: unknown): value is HeadlessOutput =>
  typeof value === "object" &&
  value !== null &&
  "data" in value &&
  (value as { data: unknown }).data !== undefined;

/** A valid output with its `blocks` replaced by the decoded copy; a bad vocabulary is a failure (REQ-PRES-03). */
const withDecodedBlocks = (output: HeadlessOutput, source: string): NormalizedOutcome => {
  if (output.blocks === undefined) return { result: ok(output) };
  const decoded = decodeBlocks(output.blocks, source);
  return decoded.isOk()
    ? { result: ok({ data: output.data, blocks: decoded.value }) }
    : { result: err(decoded.error) };
};

const crash = (source: string, cause: unknown): NormalizedOutcome => ({
  result: err(sdkErrors.unexpectedFailure(source, cause)),
  audit: "command.unhandled_crash",
});

/**
 * What a handler returned, as a contract-conforming outcome. Anything that is not a `Result` of
 * `HeadlessOutput` or `CliError` is `INTERNAL/UNEXPECTED_FAILURE` with the addon as source (REQ-EXEC-06).
 */
export const normalizeReturned = (value: unknown, source: string): NormalizedOutcome => {
  if (!isResultLike(value)) return crash(source, value);
  if (value.isOk()) {
    return isHeadlessOutput(value.value)
      ? withDecodedBlocks(value.value, source)
      : crash(source, value.value);
  }
  return isCliError(value.error) ? { result: err(value.error) } : crash(source, value.error);
};

/** What a handler threw or rejected with. Throwing a `CliError` is a contract violation of its own. */
export const normalizeThrown = (thrown: unknown, source: string): NormalizedOutcome =>
  isCliError(thrown)
    ? { result: err(sdkErrors.unexpectedFailure(source, thrown)), audit: "addon.throw_violation" }
    : crash(source, thrown);
