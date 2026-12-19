import type { ResultAsync } from "neverthrow";
import type { CliError } from "../errors/cli-error.js";

/** A value an event or span attribute may carry. */
export type TelemetryValue = string | number | boolean;
/** Named values attached to an event or span. */
export type TelemetryAttributes = Readonly<Record<string, TelemetryValue>>;

/** The span a `telemetry.span` callback receives. */
export interface SpanHandle {
  /** Sets an attribute on the span. */
  setAttribute(key: string, value: TelemetryValue): void;
  /** Records a point-in-time event inside the span. */
  addEvent(name: string, attributes?: TelemetryAttributes): void;
}

/** Events and spans owned by the Host, which adds the Addon id and sends them when telemetry is enabled. */
export interface TelemetryPort {
  /** Fire and forget. */
  track(name: string, attributes?: TelemetryAttributes): void;
  /** Like `track`, but resolves once the event is queued; a failure is a value. */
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
