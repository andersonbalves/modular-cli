import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { decideSampling, selectRecords, unitFromHex } from "./select-records.js";
import type { RecordedData } from "./span-record.js";

const scope = { addonId: "skills", trustTier: "official" as const };

const data: RecordedData = {
  spans: [
    {
      traceId: "a".repeat(32),
      spanId: "b".repeat(16),
      name: "command",
      startMs: 1,
      endMs: 2,
      attributes: {},
      events: [],
      status: "ok",
    },
  ],
  logs: [{ level: "info", message: "x", metadata: {}, atMs: 1, scope }],
  audits: [{ name: "security.env_denied", attributes: { variable: "HOME" }, atMs: 1 }],
  events: [{ name: "usage", atMs: 1, attributes: {}, scope }],
};

const keep = (policy: Partial<Parameters<typeof selectRecords>[1]>): RecordedData =>
  selectRecords(data, { usageEnabled: true, auditAlwaysOn: true, sampled: true, ...policy });

describe("REQ-TEL-04 opt-out and audit filter", () => {
  test("keeps everything when usage telemetry is enabled and the trace is sampled", () => {
    expect(keep({})).toEqual(data);
  });

  test("opt-out drops usage but keeps audit when the policy says auditAlwaysOn", () => {
    const kept = keep({ usageEnabled: false });
    expect(kept.spans).toEqual([]);
    expect(kept.logs).toEqual([]);
    expect(kept.events).toEqual([]);
    expect(kept.audits).toEqual(data.audits);
  });

  test("opt-out drops everything when the policy does not set auditAlwaysOn", () => {
    expect(keep({ usageEnabled: false, auditAlwaysOn: false })).toEqual({
      spans: [],
      logs: [],
      audits: [],
      events: [],
    });
  });

  test("auditAlwaysOn without opt-out changes nothing", () => {
    expect(keep({ auditAlwaysOn: false })).toEqual(data);
  });
});

describe("REQ-TEL-05 sampling", () => {
  test("a trace that is not sampled keeps the audit events and drops the rest", () => {
    const kept = keep({ sampled: false });
    expect(kept.spans).toEqual([]);
    expect(kept.logs).toEqual([]);
    expect(kept.events).toEqual([]);
    expect(kept.audits).toEqual(data.audits);
  });

  test("audit events are never dropped by sampling, whatever the other inputs (property)", () => {
    fc.assert(
      fc.property(fc.boolean(), fc.boolean(), (usageEnabled, sampled) => {
        const kept = keep({ usageEnabled, sampled, auditAlwaysOn: true });
        expect(kept.audits).toEqual(data.audits);
      }),
    );
  });

  test("rate 0 never samples and rate 1 always samples", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1, noNaN: true, maxExcluded: true }), (unit) => {
        expect(decideSampling(0, unit)).toBe(false);
        expect(decideSampling(1, unit)).toBe(true);
      }),
    );
  });

  test("an intermediate rate samples when the draw falls below it", () => {
    expect(decideSampling(0.25, 0.1)).toBe(true);
    expect(decideSampling(0.25, 0.25)).toBe(false);
    expect(decideSampling(0.25, 0.9)).toBe(false);
  });

  test("the draw comes from hex as a number in [0, 1)", () => {
    expect(unitFromHex("00000000")).toBe(0);
    expect(unitFromHex("80000000")).toBe(0.5);
    expect(unitFromHex("ffffffff")).toBeLessThan(1);
    fc.assert(
      fc.property(fc.stringMatching(/^[0-9a-f]{8}$/), (hex) => {
        const unit = unitFromHex(hex);
        expect(unit).toBeGreaterThanOrEqual(0);
        expect(unit).toBeLessThan(1);
      }),
    );
  });
});
