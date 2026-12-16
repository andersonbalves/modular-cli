import type { ParsedOutbox, ResourceInfo } from "./outbox-record.js";
import type { LogRecord, SpanEvent, SpanRecord } from "./span-record.js";

/** The subset of OTLP/HTTP JSON the host produces (ADR 0005). Ids are lowercase hex strings. */
export interface OtlpAnyValue {
  readonly stringValue?: string;
  readonly intValue?: string;
  readonly doubleValue?: number;
  readonly boolValue?: boolean;
}
export interface OtlpKeyValue {
  readonly key: string;
  readonly value: OtlpAnyValue;
}
export interface OtlpResource {
  readonly attributes: readonly OtlpKeyValue[];
}
export interface OtlpSpan {
  readonly traceId: string;
  readonly spanId: string;
  readonly parentSpanId?: string;
  readonly name: string;
  readonly kind: number;
  readonly startTimeUnixNano: string;
  readonly endTimeUnixNano: string;
  readonly attributes: readonly OtlpKeyValue[];
  readonly events: readonly {
    readonly name: string;
    readonly timeUnixNano: string;
    readonly attributes: readonly OtlpKeyValue[];
  }[];
  readonly status: { readonly code: number };
}
export interface OtlpLogRecord {
  readonly timeUnixNano: string;
  readonly severityNumber: number;
  readonly severityText: string;
  readonly body: { readonly stringValue: string };
  readonly attributes: readonly OtlpKeyValue[];
  readonly traceId?: string;
  readonly spanId?: string;
}
export interface OtlpTraces {
  readonly resourceSpans: readonly {
    readonly resource: OtlpResource;
    readonly scopeSpans: readonly {
      readonly scope: { readonly name: string };
      readonly spans: readonly OtlpSpan[];
    }[];
  }[];
}
export interface OtlpLogs {
  readonly resourceLogs: readonly {
    readonly resource: OtlpResource;
    readonly scopeLogs: readonly {
      readonly scope: { readonly name: string };
      readonly logRecords: readonly OtlpLogRecord[];
    }[];
  }[];
}

const SCOPE = { name: "modular-cli" };
const UNKNOWN_RESOURCE: ResourceInfo = {
  serviceVersion: "unknown",
  os: "unknown",
  arch: "unknown",
};

const SPAN_KIND = { internal: 1, client: 3 } as const;
const STATUS_CODE = { unset: 0, ok: 1, error: 2 } as const;
const SEVERITY = {
  debug: [5, "DEBUG"],
  info: [9, "INFO"],
  warn: [13, "WARN"],
  error: [17, "ERROR"],
  critical: [21, "FATAL"],
} as const;

const nanos = (ms: number): string => (BigInt(Math.trunc(ms)) * 1_000_000n).toString();

const anyValue = (value: unknown): OtlpAnyValue => {
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { boolValue: value };
  if (typeof value === "number") {
    return Number.isInteger(value) ? { intValue: String(value) } : { doubleValue: value };
  }
  return { stringValue: JSON.stringify(value) ?? "" };
};

const keyValues = (attributes: Readonly<Record<string, unknown>>): OtlpKeyValue[] =>
  Object.entries(attributes).flatMap(([key, value]) =>
    value === undefined ? [] : [{ key, value: anyValue(value) }],
  );

const resourceOf = (info: ResourceInfo): OtlpResource => ({
  attributes: keyValues({
    "service.name": "modular-cli",
    "service.version": info.serviceVersion,
    "os.type": info.os,
    "host.arch": info.arch,
  }),
});

const mapSpan = (span: SpanRecord): OtlpSpan => ({
  traceId: span.traceId,
  spanId: span.spanId,
  ...(span.parentSpanId === undefined ? {} : { parentSpanId: span.parentSpanId }),
  name: span.name,
  kind: SPAN_KIND[span.kind ?? "internal"],
  startTimeUnixNano: nanos(span.startMs),
  endTimeUnixNano: nanos(span.endMs ?? span.startMs),
  attributes: keyValues(span.attributes),
  events: span.events.map((event: SpanEvent) => ({
    name: event.name,
    timeUnixNano: nanos(event.atMs),
    attributes: keyValues(event.attributes),
  })),
  status: { code: STATUS_CODE[span.status] },
});

const logRecord = (input: {
  readonly atMs: number;
  readonly level: LogRecord["level"];
  readonly body: string;
  readonly attributes: Readonly<Record<string, unknown>>;
  readonly traceId?: string | undefined;
  readonly spanId?: string | undefined;
}): OtlpLogRecord => {
  const [severityNumber, severityText] = SEVERITY[input.level];
  return {
    timeUnixNano: nanos(input.atMs),
    severityNumber,
    severityText,
    body: { stringValue: input.body },
    attributes: keyValues(input.attributes),
    ...(input.traceId === undefined ? {} : { traceId: input.traceId }),
    ...(input.spanId === undefined ? {} : { spanId: input.spanId }),
  };
};

const scopeAttributes = (scope: {
  readonly addonId: string;
  readonly trustTier: string;
  readonly origin?: string | undefined;
}): Record<string, unknown> => ({
  addon: scope.addonId,
  trustTier: scope.trustTier,
  ...(scope.origin === undefined ? {} : { origin: scope.origin }),
});

/**
 * Converts one outbox file to OTLP/HTTP JSON (REQ-TEL-07): `traces` for `/v1/traces` and `logs` for
 * `/v1/logs`, each absent when the file has nothing for it. Pure and total.
 */
export const toOtlp = (
  parsed: ParsedOutbox,
): { readonly traces?: OtlpTraces; readonly logs?: OtlpLogs } => {
  const meta = parsed.records.find((record) => record.t === "meta");
  const resource = resourceOf(meta?.t === "meta" ? meta.resource : UNKNOWN_RESOURCE);
  const spans: OtlpSpan[] = [];
  const logs: OtlpLogRecord[] = [];

  for (const record of parsed.records) {
    switch (record.t) {
      case "meta":
        if (record.droppedFiles > 0) {
          logs.push(
            logRecord({
              atMs: record.atMs,
              level: "warn",
              body: "telemetry.outbox_dropped",
              attributes: { count: record.droppedFiles },
            }),
          );
        }
        break;
      case "span":
        spans.push(mapSpan(record));
        break;
      case "log":
        logs.push(
          logRecord({
            atMs: record.atMs,
            level: record.level,
            body: record.message,
            attributes: { ...scopeAttributes(record.scope), ...record.metadata },
            traceId: record.traceId,
            spanId: record.spanId,
          }),
        );
        break;
      case "audit":
        logs.push(
          logRecord({
            atMs: record.atMs,
            level: "warn",
            body: record.name,
            attributes: { ...record.attributes, "event.name": record.name, audit: true },
            traceId: record.traceId,
            spanId: record.spanId,
          }),
        );
        break;
      case "event":
        logs.push(
          logRecord({
            atMs: record.atMs,
            level: "info",
            body: record.name,
            attributes: { ...scopeAttributes(record.scope), ...record.attributes },
            traceId: record.traceId,
          }),
        );
        break;
    }
  }

  if (parsed.malformed > 0) {
    logs.push(
      logRecord({
        atMs: meta?.t === "meta" ? meta.atMs : 0,
        level: "warn",
        body: "telemetry.malformed_lines",
        attributes: { count: parsed.malformed },
      }),
    );
  }

  return {
    ...(spans.length === 0
      ? {}
      : { traces: { resourceSpans: [{ resource, scopeSpans: [{ scope: SCOPE, spans }] }] } }),
    ...(logs.length === 0
      ? {}
      : {
          logs: { resourceLogs: [{ resource, scopeLogs: [{ scope: SCOPE, logRecords: logs }] }] },
        }),
  };
};
