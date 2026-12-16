import { describe, expect, test } from "vitest";
import { metaRecord, type OutboxRecord } from "./outbox-record.js";
import { toOtlp } from "./otlp-mapping.js";

const traceId = "0123456789abcdef0123456789abcdef";
const root = "1111111111111111";
const child = "2222222222222222";
const scope = { addonId: "skills", trustTier: "official" as const };
const resource = { serviceVersion: "1.2.3", os: "linux", arch: "x64" };

const records: readonly OutboxRecord[] = [
  metaRecord(resource, 0, 1_700_000_000_000),
  {
    t: "span",
    traceId,
    spanId: root,
    name: "command skills list",
    startMs: 1_700_000_000_000,
    endMs: 1_700_000_000_250,
    attributes: { addon: "skills", exitCode: 0, ok: true, ratio: 0.5 },
    events: [{ name: "loaded", atMs: 1_700_000_000_100, attributes: { n: 3 } }],
    status: "ok",
  },
  {
    t: "span",
    traceId,
    spanId: child,
    parentSpanId: root,
    name: "GET",
    kind: "client",
    startMs: 1_700_000_000_050,
    endMs: 1_700_000_000_150,
    attributes: { "http.response.status_code": 503 },
    events: [],
    status: "error",
  },
  {
    t: "log",
    level: "warn",
    message: "lento",
    metadata: { retries: 2, detail: { a: 1 } },
    atMs: 1_700_000_000_120,
    scope,
    traceId,
    spanId: child,
  },
  {
    t: "audit",
    name: "security.env_denied",
    attributes: { variable: "HOME", addon: "skills" },
    atMs: 1_700_000_000_130,
    traceId,
    spanId: root,
  },
  {
    t: "event",
    name: "usage.thing",
    atMs: 1_700_000_000_140,
    attributes: { x: "y" },
    scope,
    traceId,
  },
];

const attr = (list: readonly { key: string; value: unknown }[], key: string): unknown =>
  list.find((item) => item.key === key)?.value;

describe("REQ-TEL-07 OTLP mapping", () => {
  const { traces, logs } = toOtlp({ records, malformed: 0 });

  test("resource carries service name, version, OS and architecture", () => {
    const attributes = traces!.resourceSpans[0]!.resource.attributes;
    expect(attr(attributes, "service.name")).toEqual({ stringValue: "modular-cli" });
    expect(attr(attributes, "service.version")).toEqual({ stringValue: "1.2.3" });
    expect(attr(attributes, "os.type")).toEqual({ stringValue: "linux" });
    expect(attr(attributes, "host.arch")).toEqual({ stringValue: "x64" });
    expect(logs!.resourceLogs[0]!.resource.attributes).toEqual(attributes);
  });

  const spans = traces!.resourceSpans[0]!.scopeSpans[0]!.spans;

  test("preserves ids, parent ids, names and kind", () => {
    expect(spans.map((span) => [span.traceId, span.spanId, span.parentSpanId, span.name])).toEqual([
      [traceId, root, undefined, "command skills list"],
      [traceId, child, root, "GET"],
    ]);
    expect(spans.map((span) => span.kind)).toEqual([1, 3]);
  });

  test("times are nanoseconds as decimal strings", () => {
    expect(spans[0]!.startTimeUnixNano).toBe("1700000000000000000");
    expect(spans[0]!.endTimeUnixNano).toBe("1700000000250000000");
  });

  test("status codes: ok 1, error 2, unset 0", () => {
    expect(spans.map((span) => span.status.code)).toEqual([1, 2]);
    const { endMs: _endMs, ...open } = records[1] as Extract<OutboxRecord, { t: "span" }>;
    const unset = toOtlp({
      records: [{ ...open, status: "unset" }],
      malformed: 0,
    }).traces!.resourceSpans[0]!.scopeSpans[0]!.spans[0]!;
    expect(unset.status.code).toBe(0);
    expect(unset.endTimeUnixNano).toBe(unset.startTimeUnixNano);
  });

  test("attribute values are typed", () => {
    const attributes = spans[0]!.attributes;
    expect(attr(attributes, "addon")).toEqual({ stringValue: "skills" });
    expect(attr(attributes, "exitCode")).toEqual({ intValue: "0" });
    expect(attr(attributes, "ok")).toEqual({ boolValue: true });
    expect(attr(attributes, "ratio")).toEqual({ doubleValue: 0.5 });
  });

  test("span events keep name, time and attributes", () => {
    expect(spans[0]!.events).toEqual([
      {
        name: "loaded",
        timeUnixNano: "1700000000100000000",
        attributes: [{ key: "n", value: { intValue: "3" } }],
      },
    ]);
  });

  test("logs are correlated to their span and carry severity and scope", () => {
    const lines = logs!.resourceLogs[0]!.scopeLogs[0]!.logRecords;
    const warn = lines.find((line) => line.body.stringValue === "lento")!;
    expect(warn.traceId).toBe(traceId);
    expect(warn.spanId).toBe(child);
    expect(warn.severityNumber).toBe(13);
    expect(warn.severityText).toBe("WARN");
    expect(warn.timeUnixNano).toBe("1700000000120000000");
    expect(attr(warn.attributes, "addon")).toEqual({ stringValue: "skills" });
    expect(attr(warn.attributes, "retries")).toEqual({ intValue: "2" });
    expect(attr(warn.attributes, "detail")).toEqual({ stringValue: '{"a":1}' });
  });

  test("audit events become log records marked as audit, with their span when present", () => {
    const lines = logs!.resourceLogs[0]!.scopeLogs[0]!.logRecords;
    const audit = lines.find((line) => line.body.stringValue === "security.env_denied")!;
    expect(audit.spanId).toBe(root);
    expect(attr(audit.attributes, "audit")).toEqual({ boolValue: true });
    expect(attr(audit.attributes, "event.name")).toEqual({ stringValue: "security.env_denied" });
    expect(attr(audit.attributes, "variable")).toEqual({ stringValue: "HOME" });
  });

  test("events outside any span become log records without a span id", () => {
    const lines = logs!.resourceLogs[0]!.scopeLogs[0]!.logRecords;
    const event = lines.find((line) => line.body.stringValue === "usage.thing")!;
    expect(event.spanId).toBeUndefined();
    expect(event.traceId).toBe(traceId);
  });

  test("dropped files and malformed lines are exported as counters in log records", () => {
    const out = toOtlp({ records: [metaRecord(resource, 3, 1_700_000_000_000)], malformed: 2 });
    const lines = out.logs!.resourceLogs[0]!.scopeLogs[0]!.logRecords;
    expect(lines.map((line) => [line.body.stringValue, attr(line.attributes, "count")])).toEqual([
      ["telemetry.outbox_dropped", { intValue: "3" }],
      ["telemetry.malformed_lines", { intValue: "2" }],
    ]);
    expect(out.traces).toBeUndefined();
  });

  test("a file with no spans has no traces payload; one with only spans has no logs payload", () => {
    expect(toOtlp({ records: [records[0]!, records[3]!], malformed: 0 }).traces).toBeUndefined();
    expect(toOtlp({ records: [records[0]!, records[1]!], malformed: 0 }).logs).toBeUndefined();
  });

  test("without a meta record the resource still names the service", () => {
    const out = toOtlp({ records: [records[1]!], malformed: 0 });
    expect(attr(out.traces!.resourceSpans[0]!.resource.attributes, "service.name")).toEqual({
      stringValue: "modular-cli",
    });
  });
});
