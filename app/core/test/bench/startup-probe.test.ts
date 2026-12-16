import { describe, expect, test } from "vitest";
import { lazyViolations, type Probe } from "../../bench/domain/probe.ts";

const probe = (extra: Partial<Probe>): Probe => ({
  command: "help",
  addons: 20,
  cache: "warm",
  modules: 10,
  addonPackages: 0,
  uiModules: 0,
  fsCalls: 4,
  ...extra,
});

describe("REQ-PERF-01 import regression", () => {
  test("a warm help run that loads addon code or the UI is flagged regardless of latency", () => {
    expect(lazyViolations([probe({ addonPackages: 1 }), probe({ uiModules: 2 })])).toHaveLength(2);
  });

  test("cold rebuilds and TUI runs are observations, not warm-gate violations", () => {
    expect(
      lazyViolations([
        probe({ cache: "cold", addonPackages: 20 }),
        probe({ command: "tui", uiModules: 40 }),
        probe({}),
      ]),
    ).toEqual([]);
  });
});
