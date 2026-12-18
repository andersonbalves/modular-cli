import type { Result } from "neverthrow";
import type { HeadlessOutput, JsonValue } from "../execution/headless-output.js";
import type { CliErrorCategory } from "./categories.js";
import { EXIT_SUCCESS } from "./categories.js";
import type { CliError, ErrorCode } from "./cli-error.js";
import { exitCodeOf } from "./exit-codes.js";

export const ENVELOPE_SCHEMA_VERSION = 1;

export interface SuccessEnvelope {
  readonly schemaVersion: 1;
  readonly ok: true;
  readonly data: JsonValue;
  readonly message?: string;
}

export interface FailureEnvelope {
  readonly schemaVersion: 1;
  readonly ok: false;
  readonly error: {
    readonly category: CliErrorCategory;
    readonly code: ErrorCode;
    readonly message: string;
    readonly hint?: string;
    readonly details?: Readonly<Record<string, string | number | boolean>>;
    /** The addon id, or `host` for failures raised by the CLI itself. */
    readonly source: string;
  };
}

export type Envelope = SuccessEnvelope | FailureEnvelope;

/** Only string, number and boolean survive; non-finite numbers would not round-trip through JSON. */
const redactDetails = (
  details: CliError["details"],
): Readonly<Record<string, string | number | boolean>> | undefined => {
  if (details === undefined) return undefined;
  const kept = Object.entries(details).filter(
    ([, value]) =>
      typeof value === "string" ||
      typeof value === "boolean" ||
      (typeof value === "number" && Number.isFinite(value)),
  );
  return kept.length === 0 ? undefined : Object.fromEntries(kept);
};

/**
 * Pure: turns a command outcome into the `--json` document (REQ-ERR-08). `cause`, stacks and
 * `recoverable` are never serialized (REQ-ERR-09).
 */
export const toEnvelope = (outcome: Result<HeadlessOutput, CliError>, source: string): Envelope => {
  if (outcome.isOk()) {
    // Only `data` is the machine contract: presentation blocks never enter the envelope (REQ-PRES-02).
    return { schemaVersion: ENVELOPE_SCHEMA_VERSION, ok: true, data: outcome.value.data };
  }
  const error = outcome.error;
  const details = redactDetails(error.details);
  return {
    schemaVersion: ENVELOPE_SCHEMA_VERSION,
    ok: false,
    error: {
      category: error.category,
      code: error.code,
      message: error.message,
      ...(error.hint === undefined ? {} : { hint: error.hint }),
      ...(details === undefined ? {} : { details }),
      source,
    },
  };
};

/** 0 on success, otherwise the exit code of the error category. */
export const exitCodeOfOutcome = (outcome: Result<HeadlessOutput, CliError>): number =>
  outcome.isOk() ? EXIT_SUCCESS : exitCodeOf(outcome.error);
