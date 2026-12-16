import { isSpanId, isTraceId } from "./ids.js";
import type {
  AddonScope,
  AuditRecord,
  LogRecord,
  RecordedData,
  SpanEvent,
  SpanRecord,
} from "./span-record.js";

/** Where the data came from; becomes the OTLP resource (REQ-TEL-07). */
export interface ResourceInfo {
  readonly serviceVersion: string;
  readonly os: string;
  readonly arch: string;
}

/** A usage event that no span contains (events inside a span travel with the span). */
export interface EventRecord extends SpanEvent {
  readonly traceId: string;
  readonly scope: AddonScope;
}

/** One line of an outbox file: sanitized, self-describing JSON (ADR 0005). */
export type OutboxRecord =
  | {
      readonly t: "meta";
      readonly atMs: number;
      readonly resource: ResourceInfo;
      /** Older files deleted to make room since the previous file (REQ-TEL-02). */
      readonly droppedFiles: number;
    }
  | ({ readonly t: "span" } & SpanRecord)
  | ({ readonly t: "log" } & LogRecord)
  | ({ readonly t: "audit" } & AuditRecord)
  | ({ readonly t: "event" } & EventRecord);

export const metaRecord = (
  resource: ResourceInfo,
  droppedFiles: number,
  atMs: number,
): OutboxRecord => ({
  t: "meta",
  atMs,
  resource,
  droppedFiles,
});

/** The records of one execution, in file order: spans, logs, audit events, then orphan events. */
export const recordsOf = (data: RecordedData, traceId: string): readonly OutboxRecord[] => [
  ...data.spans.map((span): OutboxRecord => ({ t: "span", ...span })),
  ...data.logs.map((log): OutboxRecord => ({ t: "log", ...log })),
  ...data.audits.map((audit): OutboxRecord => ({ t: "audit", ...audit })),
  ...data.events
    .filter((event) => event.spanId === undefined)
    .map(({ name, atMs, attributes, scope }): OutboxRecord => ({
      t: "event",
      name,
      atMs,
      attributes,
      scope,
      traceId,
    })),
];

export const toJsonl = (records: readonly OutboxRecord[]): string =>
  records.map((record) => `${JSON.stringify(record)}\n`).join("");

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isText = (value: unknown): value is string => typeof value === "string";
const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const optionalId = (value: unknown, valid: (id: string) => boolean): boolean =>
  value === undefined || (isText(value) && valid(value));

const LEVELS = new Set(["debug", "info", "warn", "error", "critical"]);
const STATUSES = new Set(["unset", "ok", "error"]);

const validShape = (value: Record<string, unknown>): boolean => {
  switch (value["t"]) {
    case "meta":
      return (
        isNumber(value["atMs"]) &&
        isRecord(value["resource"]) &&
        isText(value["resource"]["serviceVersion"]) &&
        isText(value["resource"]["os"]) &&
        isText(value["resource"]["arch"]) &&
        isNumber(value["droppedFiles"])
      );
    case "span":
      return (
        isText(value["traceId"]) &&
        isTraceId(value["traceId"]) &&
        isText(value["spanId"]) &&
        isSpanId(value["spanId"]) &&
        optionalId(value["parentSpanId"], isSpanId) &&
        isText(value["name"]) &&
        isNumber(value["startMs"]) &&
        (value["endMs"] === undefined || isNumber(value["endMs"])) &&
        isRecord(value["attributes"]) &&
        Array.isArray(value["events"]) &&
        isText(value["status"]) &&
        STATUSES.has(value["status"])
      );
    case "log":
      return (
        isText(value["level"]) &&
        LEVELS.has(value["level"]) &&
        isText(value["message"]) &&
        isNumber(value["atMs"]) &&
        isRecord(value["scope"]) &&
        optionalId(value["traceId"], isTraceId) &&
        optionalId(value["spanId"], isSpanId)
      );
    case "audit":
      return (
        isText(value["name"]) &&
        isRecord(value["attributes"]) &&
        isNumber(value["atMs"]) &&
        optionalId(value["traceId"], isTraceId) &&
        optionalId(value["spanId"], isSpanId)
      );
    case "event":
      return (
        isText(value["name"]) &&
        isNumber(value["atMs"]) &&
        isRecord(value["attributes"]) &&
        isRecord(value["scope"]) &&
        isText(value["traceId"]) &&
        isTraceId(value["traceId"])
      );
    default:
      return false;
  }
};

export interface ParsedOutbox {
  readonly records: readonly OutboxRecord[];
  /** Lines that were not valid records; dropped and counted (design failure mapping). */
  readonly malformed: number;
}

/** Reads an outbox file. Total: a bad line is counted and skipped, never thrown. */
export const parseOutbox = (text: string): ParsedOutbox => {
  const records: OutboxRecord[] = [];
  let malformed = 0;
  for (const line of text.split("\n")) {
    if (line.trim() === "") continue;
    try {
      const value: unknown = JSON.parse(line);
      if (isRecord(value) && validShape(value)) records.push(value as unknown as OutboxRecord);
      else malformed += 1;
    } catch {
      malformed += 1;
    }
  }
  return { records, malformed };
};
