import { okAsync } from "neverthrow";
import type { LogMetadata, LoggerPort } from "../../domain/ports/logger-port.js";

export type LogLevel = "debug" | "info" | "warn" | "error" | "critical";

export interface LogCapture {
  readonly level: LogLevel;
  /** `critical` is queued durably; every other level is fire and forget. */
  readonly delivery: "fire-and-forget" | "durable";
  readonly message: string;
  readonly metadata?: LogMetadata;
}

export const createLoggerFake = (captures: LogCapture[]): LoggerPort => {
  const record = (level: LogLevel, message: string, metadata?: LogMetadata): void => {
    captures.push({
      level,
      delivery: level === "critical" ? "durable" : "fire-and-forget",
      message,
      ...(metadata === undefined ? {} : { metadata }),
    });
  };
  return {
    debug: (message, metadata) => record("debug", message, metadata),
    info: (message, metadata) => record("info", message, metadata),
    warn: (message, metadata) => record("warn", message, metadata),
    error: (message, metadata) => record("error", message, metadata),
    critical: (message, metadata) => {
      record("critical", message, metadata);
      return okAsync(undefined);
    },
  };
};
