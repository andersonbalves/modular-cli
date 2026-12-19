import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { deriveGifScenarios, GIF_COLUMNS, GIF_ROWS } from "./gif-scenarios";

const names = fc.uniqueArray(fc.stringMatching(/^[A-Z][A-Za-z]{2,12}$/), { maxLength: 15 });

describe("deriveGifScenarios properties", () => {
  it("yields exactly one scenario per component, in the same order, at one size", () => {
    fc.assert(
      fc.property(names, (list) => {
        const scenarios = deriveGifScenarios(list.map((id) => ({ id, title: id })));
        expect(scenarios.map((item) => item.component)).toEqual(list);
        for (const { scenario } of scenarios)
          expect([scenario.columns, scenario.rows]).toEqual([GIF_COLUMNS, GIF_ROWS]);
      }),
    );
  });

  it("records each component alone, whatever its position in the catalog", () => {
    fc.assert(
      fc.property(names, (list) => {
        const scenarios = deriveGifScenarios(list.map((id) => ({ id, title: id })));
        for (const { component, scenario } of scenarios) {
          expect(scenario.argv).toEqual(["showcase", "demo", component]);
          expect(scenario.input.map(({ text }) => text)).toEqual(["\x1b"]);
        }
      }),
    );
  });
});
