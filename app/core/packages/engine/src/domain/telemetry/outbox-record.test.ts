import { describe, expect, test } from "vitest";
import { metaRecord, parseOutbox, recordsOf, toJsonl } from "./outbox-record.js";
import type { RecordedData } from "./span-record.js";

const traceId = "a".repeat(32);
const scope = { addonId: "skills", trustTier: "official" as const };
const resource = { serviceVersion: "1.2.3", os: "linux", arch: "x64" };

const data: RecordedData = {
  spans: [
    {
      traceId,
      spanId: "b".repeat(16),
      name: "command",
      startMs: 1,
      endMs: 2,
      attributes: { a: 1 },
      events: [],
      status: "ok",
    },
  ],
  logs: [{ level: "warn", message: "m", metadata: { k: "v" }, atMs: 1, scope, traceId }],
  audits: [{ name: "security.env_denied", attributes: { variable: "X" }, atMs: 1, traceId }],
  events: [
    { name: "inside", atMs: 1, attributes: {}, scope, spanId: "b".repeat(16) },
    { name: "orphan", atMs: 1, attributes: {}, scope },
  ],
};

describe("outbox records", () => {
  test("round-trips through JSONL, keeping only events that no span contains", () => {
    const records = [metaRecord(resource, 2, 5), ...recordsOf(data, traceId)];
    const parsed = parseOutbox(toJsonl(records));
    expect(parsed.malformed).toBe(0);
    expect(parsed.records.map((record) => record.t)).toEqual([
      "meta",
      "span",
      "log",
      "audit",
      "event",
    ]);
    expect(parsed.records).toEqual(records);
  });

  test("one record per line, newline-terminated", () => {
    const text = toJsonl([metaRecord(resource, 0, 5), ...recordsOf(data, traceId)]);
    expect(text.endsWith("\n")).toBe(true);
    expect(text.trimEnd().split("\n")).toHaveLength(5);
  });

  test("counts and skips malformed lines and unknown or invalid records", () => {
    const text = [
      "not json",
      "[]",
      '{"t":"mystery"}',
      '{"t":"span","traceId":"short","spanId":"x","name":"n","startMs":1,"attributes":{},"events":[],"status":"ok"}',
      JSON.stringify({ t: "meta", atMs: 1, resource, droppedFiles: 0 }),
      "",
    ].join("\n");
    const parsed = parseOutbox(text);
    expect(parsed.malformed).toBe(4);
    expect(parsed.records).toHaveLength(1);
  });
});
