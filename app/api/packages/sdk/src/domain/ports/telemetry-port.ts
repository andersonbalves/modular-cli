import type { ResultAsync } from "neverthrow";
import type { CliError } from "../errors/cli-error.js";

export type TelemetryValue = string | number | boolean;
export type TelemetryAttributes = Readonly<Record<string, TelemetryValue>>;

export interface SpanHandle {
  setAttribute(key: string, value: TelemetryValue): void;
  addEvent(name: string, attributes?: TelemetryAttributes): void;
}

export interface TelemetryPort {
  /** Fire and forget. */
  track(name: string, attributes?: TelemetryAttributes): void;
  trackImmediate(name: string, attributes?: TelemetryAttributes): ResultAsync<void, CliError>;
  /**
   * Runs `fn` inside a span that is a child of the current command span and returns its result unchanged.
   * An `Err` marks the span as error with the error's category and code (REQ-PORT-06).
   */
  span<T>(
    name: string,
    fn: (span: SpanHandle) => ResultAsync<T, CliError>,
    attributes?: TelemetryAttributes,
  ): ResultAsync<T, CliError>;
}
