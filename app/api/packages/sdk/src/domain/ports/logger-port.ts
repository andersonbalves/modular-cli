import type { ResultAsync } from "neverthrow";
import type { CliError } from "../errors/cli-error.js";

/** Extra fields attached to a log record. */
export type LogMetadata = Readonly<Record<string, unknown>>;

/** Log records owned by the Host, which decides where they go and which are shown. */
export interface LoggerPort {
  /** Detail for diagnosing a problem; shown with `--verbose`. */
  debug(message: string, metadata?: LogMetadata): void;
  /** A normal event worth recording. */
  info(message: string, metadata?: LogMetadata): void;
  /** Something unexpected that did not stop the command. */
  warn(message: string, metadata?: LogMetadata): void;
  /** A failure the command reports. */
  error(message: string, metadata?: LogMetadata): void;
  /** Resolves after the record is durably queued; a failure is a value, never a throw. */
  critical(message: string, metadata?: LogMetadata): ResultAsync<void, CliError>;
}
