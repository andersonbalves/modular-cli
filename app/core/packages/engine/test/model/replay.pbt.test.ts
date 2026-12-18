import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { decideConsent } from "../../src/domain/install/decide-consent.js";
import { consentCeilingProperty } from "./consent-invariant.js";
import { consentIgnoringCeiling, systemWithForeignAbort } from "./faulty.js";
import { preparedProperty } from "./prepared-model.js";
import records from "./replay-records.json" with { type: "json" };

describe("REQ-GATE-15 reproducible counterexamples", () => {
  test("the records were taken with the installed fast-check", () => {
    expect(fc.__version).toBe(records.fastCheck);
  });

  test("REQ-INST-07 the consent ceiling invariant holds and catches a planted fault", () => {
    fc.assert(consentCeilingProperty(decideConsent));

    const { seed, path, counterexample } = records.consentCeiling;
    const found = fc.check(consentCeilingProperty(consentIgnoringCeiling), { seed });
    expect(found.failed).toBe(true);
    expect([found.counterexamplePath, String(found.counterexample)]).toEqual([
      path,
      counterexample,
    ]);

    const replayed = fc.check(consentCeilingProperty(consentIgnoringCeiling), {
      seed,
      path,
      endOnFailure: true,
    });
    expect([replayed.failed, replayed.numRuns, String(replayed.counterexample)]).toEqual([
      true,
      1,
      counterexample,
    ]);
  });

  test("REQ-MOD-06 the model catches a faulty ownership transition and replays it", async () => {
    const { seed, path, replayPath, counterexample } = records.foreignAbort;
    const found = await fc.check(preparedProperty(systemWithForeignAbort), { seed });
    expect(found.failed).toBe(true);
    expect([found.counterexamplePath, String(found.counterexample)]).toEqual([
      path,
      counterexample,
    ]);

    const replayed = await fc.check(preparedProperty(systemWithForeignAbort, replayPath), {
      seed,
      path,
      endOnFailure: true,
    });
    expect([replayed.failed, replayed.numRuns, String(replayed.counterexample)]).toEqual([
      true,
      1,
      counterexample,
    ]);
    expect(replayed.errorInstance).toMatchObject({
      message: expect.stringContaining("INV-HANDLE"),
    });
  }, 60_000);
});
