import { expect, test } from "vitest";
import { execute } from "../../bench/adapters/runners.ts";

test("REQ-PERF-02 an executor is not started while a service is down", async () => {
  const down = { revision: "abc", binary: "1", fixtures: "2", services: "down" };

  const run = await execute(
    "cucumber",
    { workers: 1, paths: ["parity-fixtures/discovery"] },
    async () => down,
  );

  expect(run).toEqual({
    wallMs: 0,
    conditions: down,
    report: {
      runner: "cucumber",
      workers: 1,
      success: false,
      totalMs: 0,
      phases: [],
      cases: [],
    },
  });
});
