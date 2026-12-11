import { AsyncLocalStorage } from "node:async_hooks";
import { okAsync, type ResultAsync } from "neverthrow";
import type { CliError } from "../../domain/errors/cli-error.js";
import type {
  SpanHandle,
  TelemetryAttributes,
  TelemetryPort,
  TelemetryValue,
} from "../../domain/ports/telemetry-port.js";
import type { Clock } from "./clock.js";

export interface EventCapture {
  readonly name: string;
  readonly delivery: "fire-and-forget" | "immediate";
  readonly attributes: TelemetryAttributes;
}

export interface SpanEventCapture {
  readonly name: string;
  readonly attributes: TelemetryAttributes;
}

export interface SpanCapture {
  /** Counter id (`span-1`, `span-2`, ...), in call order. */
  readonly id: string;
  readonly name: string;
  /** Id of the enclosing span, or `null` for a root span. */
  readonly parent: string | null;
  readonly attributes: Readonly<Record<string, TelemetryValue>>;
  readonly events: readonly SpanEventCapture[];
  readonly status: "unset" | "ok" | "error";
  readonly errorCategory?: string;
  readonly errorCode?: string;
  readonly startedAt: number;
  readonly endedAt?: number;
}

type MutableSpan = {
  -readonly [K in keyof SpanCapture]: SpanCapture[K];
} & { attributes: Record<string, TelemetryValue>; events: SpanEventCapture[] };

export interface TelemetryFake {
  readonly port: TelemetryPort;
}

/**
 * In-memory `TelemetryPort`. Ambient parenting uses `AsyncLocalStorage`, the same mechanism the host
 * uses, so a nested `span` becomes a child of the span it runs in (REQ-PORT-06).
 */
export const createTelemetryFake = (
  events: EventCapture[],
  spans: SpanCapture[],
  clock: Clock,
): TelemetryFake => {
  const current = new AsyncLocalStorage<string>();
  let counter = 0;

  const span = <T>(
    name: string,
    fn: (handle: SpanHandle) => ResultAsync<T, CliError>,
    attributes: TelemetryAttributes = {},
  ): ResultAsync<T, CliError> => {
    counter += 1;
    const record: MutableSpan = {
      id: `span-${counter}`,
      name,
      parent: current.getStore() ?? null,
      attributes: { ...attributes },
      events: [],
      status: "unset",
      startedAt: clock(),
    };
    spans.push(record);
    const handle: SpanHandle = {
      setAttribute: (key, value) => {
        record.attributes[key] = value;
      },
      addEvent: (eventName, eventAttributes = {}) => {
        record.events.push({ name: eventName, attributes: { ...eventAttributes } });
      },
    };
    const end = (): void => {
      record.endedAt = clock();
    };
    try {
      return current
        .run(record.id, () => fn(handle))
        .andTee(() => {
          record.status = "ok";
          end();
        })
        .orTee((error) => {
          record.status = "error";
          record.errorCategory = error.category;
          record.errorCode = error.code;
          record.attributes["error.category"] = error.category;
          record.attributes["error.code"] = error.code;
          end();
        });
    } catch (thrown) {
      record.status = "error";
      end();
      throw thrown;
    }
  };

  const port: TelemetryPort = {
    track: (name, attributes = {}) => {
      events.push({ name, delivery: "fire-and-forget", attributes: { ...attributes } });
    },
    trackImmediate: (name, attributes = {}) => {
      events.push({ name, delivery: "immediate", attributes: { ...attributes } });
      return okAsync(undefined);
    },
    span,
  };
  return { port };
};
