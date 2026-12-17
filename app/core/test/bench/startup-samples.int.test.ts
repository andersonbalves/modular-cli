import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { applyCacheState } from "../../bench/domain/cache-state.ts";
import { summarize, type Sample } from "../../bench/domain/summarize.ts";

const sample = (durationMs: number, extra: Partial<Sample> = {}): Sample => ({
  command: "help",
  addons: 20,
  cache: "warm",
  durationMs,
  failed: false,
  ...extra,
});

describe("REQ-PERF-01 sample aggregation", () => {
  test("median of odd and even sample counts", () => {
    expect(summarize([sample(30), sample(10), sample(20)])[0]?.medianMs).toBe(20);
    expect(summarize([sample(40), sample(10), sample(20), sample(30)])[0]?.medianMs).toBe(25);
  });

  test("p95 is absent below 20 samples and nearest-rank from 20 on", () => {
    const of = (count: number) =>
      summarize(Array.from({ length: count }, (_, index) => sample(index + 1)))[0];
    expect(of(19)?.p95Ms).toBeUndefined();
    expect(of(20)?.p95Ms).toBe(19);
    expect(of(100)?.p95Ms).toBe(95);
  });

  test("a metric no sample carries stays absent instead of becoming zero", () => {
    const [row] = summarize([sample(10), sample(12)]);
    expect(row?.peakRssBytes).toBeUndefined();
    expect(summarize([sample(10, { rssBytes: 5 }), sample(12)])[0]?.peakRssBytes).toBe(5);
  });

  test("failed samples are counted and kept out of the timing distribution", () => {
    const [row] = summarize([sample(10), sample(9000, { failed: true })]);
    expect(row).toMatchObject({ samples: 2, failures: 1, medianMs: 10, durationsMs: [10] });
    expect(summarize([sample(1, { failed: true })])[0]?.medianMs).toBeUndefined();
  });

  test("conditions are never mixed in one row", () => {
    const rows = summarize([
      sample(1),
      sample(2, { cache: "cold" }),
      sample(3, { addons: 100 }),
      sample(4, { command: "version" }),
    ]);
    expect(rows).toHaveLength(4);
  });

  test("the summary does not depend on the sample order", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 1, max: 10_000 }), { minLength: 1, maxLength: 60 }),
        (durations) => {
          const rows = (values: readonly number[]) => {
            const [row] = summarize(values.map((value) => sample(value)));
            return [row?.medianMs, row?.p95Ms];
          };
          expect(rows([...durations].reverse())).toEqual(rows(durations));
        },
      ),
    );
  });
});

describe("REQ-PERF-01 cache fixtures", () => {
  const entry = (version: string) => ({ key: { version }, status: "valid" });
  const warm = JSON.stringify({
    schemaVersion: 1,
    cliVersion: "0.1.0",
    entries: { "@gate/a": entry("1.0.0"), "@gate/b": entry("1.0.0") },
  });

  test("cold removes the cache and warm keeps it", () => {
    expect(applyCacheState("cold", warm)).toBeUndefined();
    expect(applyCacheState("warm", warm)).toBe(warm);
  });

  test("corrupt is not valid JSON", () => {
    expect(() => JSON.parse(applyCacheState("corrupt", warm)!) as unknown).toThrow(SyntaxError);
  });

  test("stale changes the key of exactly one entry", () => {
    const stale = JSON.parse(applyCacheState("stale", warm)!) as {
      entries: Record<string, unknown>;
    };
    const original = (JSON.parse(warm) as typeof stale).entries;
    const changed = Object.keys(original).filter(
      (name) => JSON.stringify(stale.entries[name]) !== JSON.stringify(original[name]),
    );
    expect(changed).toEqual(["@gate/a"]);
  });
});
