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
  test("requires trust and reports declared permissions", () => {
    const error = decideConsent(base)._unsafeUnwrapErr();
    expect(error.code).toBe("CONSENT_REQUIRED");
    expect(error.message).toContain("auth");
    expect(error.message).toContain("A");
  });
  test("official packages need no grant", () => {
    expect(decideConsent({ ...base, tier: "official" })._unsafeUnwrap()).toEqual({ env: [] });
  });
  test("keeps earlier grants and accepts a partial new grant", () => {
    expect(
      decideConsent({
        ...base,
        trust: true,
        previous: ["A"],
        grantEnv: ["B", "C"],
      })._unsafeUnwrap(),
    ).toEqual({ env: ["A", "B"] });
  });
  test("interactive cancellation refuses consent", () => {
    expect(
      decideConsent({
        ...base,
        trust: true,
        answer: { accepted: false, env: [] },
      })._unsafeUnwrapErr().code,
    ).toBe("CONSENT_REQUIRED");
  });
  test("update keeps only previously granted declared env names within the ceiling", () => {
    expect(
      decideConsent({
        ...base,
        trust: true,
        previous: ["A", "B", "OLD"],
        declared: { env: ["A", "B", "NEW"] },
        ceiling: { auth: false, env: ["A", "NEW"], spawn: [] },
      })._unsafeUnwrap(),
    ).toEqual({ env: ["A"] });
  });
  test("interactive acceptance grants only selected names", () => {
    expect(
      decideConsent({ ...base, answer: { accepted: true, env: ["B"] } })._unsafeUnwrap(),
    ).toEqual({ env: ["B"] });
  });
});
