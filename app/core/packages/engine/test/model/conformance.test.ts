import fc from "fast-check";
import { describe, test } from "vitest";
import { preparedProperty } from "./prepared-model.js";
import { createPreparedSystem } from "./prepared-system.js";

const { MODEL_SEED, MODEL_PATH, MODEL_REPLAY_PATH, MODEL_RUNS } = process.env;

describe("REQ-GATE-15 prepared operations match their model", () => {
  // REQ-MOD-05/06, REQ-INST-12: invariant IDs and replay commands are in ./README.md.
  test("REQ-MOD-06 prepare, commit, abort, contention, cleanup and faults", async () => {
    await fc.assert(preparedProperty(createPreparedSystem, MODEL_REPLAY_PATH), {
      numRuns: Number(MODEL_RUNS ?? 100),
      ...(MODEL_SEED === undefined ? {} : { seed: Number(MODEL_SEED) }),
      ...(MODEL_PATH === undefined ? {} : { path: MODEL_PATH, endOnFailure: true }),
    });
  }, 120_000);
});
