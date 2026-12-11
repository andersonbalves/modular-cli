import type { ResultAsync } from "neverthrow";
import type { CliError } from "../errors/cli-error.js";

export type LogMetadata = Readonly<Record<string, unknown>>;

export interface LoggerPort {
  debug(message: string, metadata?: LogMetadata): void;
  info(message: string, metadata?: LogMetadata): void;
  warn(message: string, metadata?: LogMetadata): void;
  error(message: string, metadata?: LogMetadata): void;
  /** Resolves after the record is durably queued; a failure is a value, never a throw. */
  critical(message: string, metadata?: LogMetadata): ResultAsync<void, CliError>;
}
