import { describe, expect, test } from "vitest";
import { accountPhases, type Interval } from "../../bench/domain/phases.ts";

const at = (phase: string, worker: string, startMs: number, endMs: number): Interval => ({
  phase,
  worker,
  startMs,
  endMs,
});

describe("REQ-PERF-02 phase accounting", () => {
  test("overlapping workers count once in wall time and fully in busy time", () => {
    const account = accountPhases([at("scenario", "0", 10, 40), at("scenario", "1", 20, 60)], 100);
    expect(account.phases["scenario"]).toEqual({ wallMs: 50, busyMs: 70 });
  });

  test("setup, scenarios and cleanup are separate and the remainder stays visible", () => {
    const account = accountPhases(
      [
        at("setup", "0", 0, 30),
        at("scenario", "0", 30, 70),
        at("cleanup", "0", 70, 80),
        at("scenario", "0", 90, 95),
      ],
      100,
    );
    expect(account.totalMs).toBe(100);
    expect(account.phases["setup"]?.wallMs).toBe(30);
    expect(account.phases["scenario"]?.wallMs).toBe(45);
    expect(account.phases["cleanup"]?.wallMs).toBe(10);
    expect(account.unaccountedMs).toBe(15);
  });

  test("phases that overlap each other are not subtracted twice from the total", () => {
    const account = accountPhases([at("setup", "0", 0, 50), at("scenario", "1", 25, 75)], 100);
    expect(account.unaccountedMs).toBe(25);
  });
});
