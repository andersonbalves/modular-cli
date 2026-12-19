import fc from "fast-check";
import { describe, expect, test } from "vitest";
import { decideConsent, type ConsentInput } from "./decide-consent.js";

const base: ConsentInput = {
  packageName: "addon",
  tier: "community",
  declared: { env: ["A", "B"], auth: true },
  ceiling: { auth: false, env: ["A", "B"], spawn: [] },
  previous: [],
  trust: false,
  grantEnv: [],
};
describe("REQ-INST-07/09 consent", () => {
  test("grants are subsets of declarations and ceiling", () => {
    const names = fc.constantFrom("A", "B", "C");
    fc.assert(
      fc.property(
        fc.array(names),
        fc.array(names),
        fc.array(names),
        (declared, ceiling, granted) => {
          const result = decideConsent({
            ...base,
            declared: { env: declared },
            ceiling: { auth: false, env: ceiling, spawn: [] },
            trust: true,
            grantEnv: granted,
          })._unsafeUnwrap();
          expect(
            result.env.every(
              (name) =>
                (declared as readonly string[]).includes(name) &&
                (ceiling as readonly string[]).includes(name) &&
                (granted as readonly string[]).includes(name),
            ),
          ).toBe(true);
        },
      ),
    );
  });
});
