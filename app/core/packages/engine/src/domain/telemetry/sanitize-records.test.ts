import { describe, expect, test } from "vitest";
import { REDACTED } from "./sanitize.js";
import { sanitizeRecordedData } from "./sanitize-records.js";
import type { RecordedData } from "./span-record.js";

const context = { homeDir: "/home/ana", secretValues: ["s3cr3t"] };
const event = { name: "s3cr3t", attributes: { path: "/home/ana/x" } };
const data = {
  spans: [{ name: "s3cr3t", attributes: { token: "abc" }, events: [event] }],
  logs: [{ message: "s3cr3t", metadata: { password: "abc" } }],
  audits: [event],
  events: [event],
} as unknown as RecordedData;

describe("REQ-TEL-03 sanitized recorded data", () => {
  test("cleans names, attributes, messages and metadata of every record", () => {
    const clean = { name: REDACTED, attributes: { path: "~/x" } };
    expect(sanitizeRecordedData(data, context)).toEqual({
      spans: [{ name: REDACTED, attributes: { token: REDACTED }, events: [clean] }],
      logs: [{ message: REDACTED, metadata: { password: REDACTED } }],
      audits: [clean],
      events: [clean],
    });
  });
});
