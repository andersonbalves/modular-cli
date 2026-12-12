import { AsyncLocalStorage } from "node:async_hooks";
import {
  ResultAsync,
  okAsync,
  type CliError,
  type SpanHandle,
  type TelemetryAttributes,
  type TelemetryPort,
  type TelemetryValue,
} from "@modular-cli/sdk";
import { redactSecrets } from "../../domain/execution/addon-settings.js";
import { newSpanId, newTraceId } from "../../domain/telemetry/ids.js";
import {
  auditAttributes,
  type AddonScope,
  type LogRecord,
  type RecordedData,
  type SpanEvent,
  type SpanRecord,
} from "../../domain/telemetry/span-record.js";
import type { ClockPort, IdsPort } from "../../ports.js";

interface OpenSpan {
  record: {
    -readonly [K in keyof SpanRecord]: SpanRecord[K];
  };
  events: SpanEvent[];
  attributes: Record<string, TelemetryValue>;
}

export interface CommandSpan {
  /** Runs `fn` with the command span as the active span, so addon spans become its children. */
  run<T>(fn: () => Promise<T>): Promise<T>;
  end(attributes: TelemetryAttributes, status: "ok" | "error"): void;
}

/**
 * In-memory telemetry for the run (REQ-EXEC-04): spans, events, log records and audit events.
 * Nothing is persisted or exported by this change; `observability` adds a sink behind the same port.
 */
export interface Recorder {
  readonly traceId: string;
  openCommandSpan(name: string, scope: AddonScope, attributes: TelemetryAttributes): CommandSpan;
  telemetryFor(scope: AddonScope, secretValues?: readonly string[]): TelemetryPort;
  log(record: Omit<LogRecord, "atMs" | "traceId" | "spanId">): void;
  /** Records an audit event once per `dedupeKey` (REQ-POL-05). */
  audit(name: string, scope: AddonScope, extra: TelemetryAttributes, dedupeKey?: string): void;
  snapshot(): RecordedData;
}

export const createRecorder = (deps: {
  readonly clock: ClockPort;
  readonly ids: IdsPort;
}): Recorder => {
  const traceId = newTraceId((bytes) => deps.ids.randomHex(bytes));
  const storage = new AsyncLocalStorage<OpenSpan>();
  const spans: OpenSpan[] = [];
  const logs: LogRecord[] = [];
  const audits: RecordedData["audits"][number][] = [];
  const events: RecordedData["events"][number][] = [];
  const seen = new Set<string>();

  const open = (
    name: string,
    parent: OpenSpan | undefined,
    attributes: TelemetryAttributes,
  ): OpenSpan => {
    const span: OpenSpan = {
      record: {
        traceId,
        spanId: newSpanId((bytes) => deps.ids.randomHex(bytes)),
        ...(parent === undefined ? {} : { parentSpanId: parent.record.spanId }),
        name,
        startMs: deps.clock.now(),
        attributes: {},
        events: [],
        status: "unset",
      },
      events: [],
      attributes: { ...attributes },
    };
    spans.push(span);
    return span;
  };

  const close = (span: OpenSpan, status: "ok" | "error"): void => {
    span.record.endMs = deps.clock.now();
    span.record.status = status;
  };

  const redactValue = (value: TelemetryValue, secrets: readonly string[]): TelemetryValue =>
    typeof value === "string" ? redactSecrets(value, secrets) : value;

  const redactAttributes = (
    attributes: TelemetryAttributes | undefined,
    secrets: readonly string[],
  ): TelemetryAttributes =>
    Object.fromEntries(
      Object.entries(attributes ?? {}).map(([key, value]) => [key, redactValue(value, secrets)]),
    );

  return {
    traceId,

    openCommandSpan: (name, scope, attributes) => {
      const span = open(name, undefined, {
        addon: scope.addonId,
        trustTier: scope.trustTier,
        ...attributes,
      });
      return {
        run: (fn) => storage.run(span, fn),
        end: (final, status) => {
          Object.assign(span.attributes, final);
          close(span, status);
        },
      };
    },

    telemetryFor: (scope, secretValues = []): TelemetryPort => {
      const recordEvent = (name: string, attributes: TelemetryAttributes | undefined): void => {
        const active = storage.getStore();
        const event: SpanEvent = {
          name,
          atMs: deps.clock.now(),
          attributes: redactAttributes(attributes, secretValues),
        };
        if (active !== undefined) active.events.push(event);
        events.push({
          ...event,
          scope,
          ...(active === undefined ? {} : { spanId: active.record.spanId }),
        });
      };
      return {
        track: (name, attributes) => recordEvent(name, attributes),
        trackImmediate: (name, attributes): ResultAsync<void, CliError> => {
          recordEvent(name, attributes);
          return okAsync(undefined);
        },
        span: (name, fn, attributes) => {
          const span = open(name, storage.getStore(), {
            addon: scope.addonId,
            ...redactAttributes(attributes, secretValues),
          });
          const handle: SpanHandle = {
            setAttribute: (key, value) => {
              span.attributes[key] = redactValue(value, secretValues);
            },
            addEvent: (eventName, eventAttributes) => {
              span.events.push({
                name: eventName,
                atMs: deps.clock.now(),
                attributes: redactAttributes(eventAttributes, secretValues),
              });
            },
          };
          return new ResultAsync(
            storage.run(span, async () => {
              const result = await fn(handle);
              close(span, result.isOk() ? "ok" : "error");
              return result;
            }),
          );
        },
      };
    },

    log: (record) => {
      const active = storage.getStore();
      logs.push({
        ...record,
        atMs: deps.clock.now(),
        traceId,
        ...(active === undefined ? {} : { spanId: active.record.spanId }),
      });
    },

    audit: (name, scope, extra, dedupeKey) => {
      if (dedupeKey !== undefined) {
        const key = `${name}:${scope.addonId}:${dedupeKey}`;
        if (seen.has(key)) return;
        seen.add(key);
      }
      const active = storage.getStore();
      audits.push({
        name,
        attributes: auditAttributes(scope, extra),
        atMs: deps.clock.now(),
        traceId,
        ...(active === undefined ? {} : { spanId: active.record.spanId }),
      });
    },

    snapshot: () => ({
      spans: spans.map((span): SpanRecord => ({
        ...span.record,
        attributes: { ...span.attributes },
        events: [...span.events],
      })),
      logs: [...logs],
      audits: [...audits],
      events: [...events],
    }),
  };
};
