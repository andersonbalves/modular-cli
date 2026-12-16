import type { TelemetryAttributes } from "@modular-cli/sdk";
import { sanitizeString, sanitizeValue, type SanitizeContext } from "./sanitize.js";
import type { RecordedData, SpanEvent } from "./span-record.js";

const attributes = (value: TelemetryAttributes, context: SanitizeContext): TelemetryAttributes =>
  sanitizeValue(value, context) as TelemetryAttributes;

const event = <T extends SpanEvent>(item: T, context: SanitizeContext): T => ({
  ...item,
  name: sanitizeString(item.name, context),
  attributes: attributes(item.attributes, context),
});

/**
 * Everything the run recorded, sanitized before it is persisted (REQ-TEL-03): span and event names,
 * attribute values, log messages and metadata. Ids, times, levels and addon scope are kept.
 */
export const sanitizeRecordedData = (
  data: RecordedData,
  context: SanitizeContext,
): RecordedData => ({
  spans: data.spans.map((span) => ({
    ...span,
    name: sanitizeString(span.name, context),
    attributes: attributes(span.attributes, context),
    events: span.events.map((item) => event(item, context)),
  })),
  logs: data.logs.map((log) => ({
    ...log,
    message: sanitizeString(log.message, context),
    metadata: sanitizeValue(log.metadata, context) as Record<string, unknown>,
  })),
  audits: data.audits.map((audit) => event(audit, context)),
  events: data.events.map((item) => event(item, context)),
});
