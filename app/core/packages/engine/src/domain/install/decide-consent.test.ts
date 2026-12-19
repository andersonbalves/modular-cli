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
    expect(decideConsent({ ...base, tier: "official" })._unsafeUnwrap()).toEqual({
      env: [],
      spawn: [],
    });
  });
  test("keeps earlier grants and accepts a partial new grant", () => {
    expect(
      decideConsent({
        ...base,
        trust: true,
        previous: ["A"],
        grantEnv: ["B", "C"],
      })._unsafeUnwrap(),
    ).toEqual({ env: ["A", "B"], spawn: [] });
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
    ).toEqual({ env: ["A"], spawn: [] });
  });
  test("interactive acceptance grants only selected names", () => {
    expect(
      decideConsent({ ...base, answer: { accepted: true, env: ["B"] } })._unsafeUnwrap(),
    ).toEqual({ env: ["B"], spawn: [] });
  });

  test("REQ-INST-07 --trust alone grants no executable", () => {
    const decision = decideConsent({
      ...base,
      trust: true,
      declared: { spawn: ["devin"] },
      ceiling: { auth: false, env: [], spawn: ["*"] },
    })._unsafeUnwrap();
    expect(decision.spawn).toEqual([]);
  });

  test("REQ-INST-07 --grant-spawn records only declared executables within the ceiling", () => {
    const decision = decideConsent({
      ...base,
      trust: true,
      declared: { spawn: ["devin", "bash"] },
      ceiling: { auth: false, env: [], spawn: ["devin", "bash"] },
      grantSpawn: ["devin", "node"],
    })._unsafeUnwrap();
    expect(decision.spawn).toEqual(["devin"]);
    const narrow = decideConsent({
      ...base,
      trust: true,
      declared: { spawn: ["devin"] },
      ceiling: { auth: false, env: [], spawn: [] },
      grantSpawn: ["devin"],
    })._unsafeUnwrap();
    expect(narrow.spawn).toEqual([]);
  });

  test("REQ-INST-07 an update keeps old executable grants and does not grant new ones", () => {
    const decision = decideConsent({
      ...base,
      trust: true,
      declared: { spawn: ["devin", "novo"] },
      ceiling: { auth: false, env: [], spawn: ["*"] },
      previousSpawn: ["devin", "removido"],
    })._unsafeUnwrap();
    expect(decision.spawn).toEqual(["devin"]);
  });

  test("REQ-INST-07 the refusal lists the executables that were asked", () => {
    const error = decideConsent({ ...base, declared: { spawn: ["devin"] } })._unsafeUnwrapErr();
    expect(error.message).toContain("executar devin");
    expect(error.hint).toContain("--grant-spawn");
  });

  test("REQ-INST-07 interactive answers choose the executables", () => {
    const decision = decideConsent({
      ...base,
      declared: { spawn: ["devin", "bash"] },
      ceiling: { auth: false, env: [], spawn: ["*"] },
      answer: { accepted: true, env: [], spawn: ["bash"] },
    })._unsafeUnwrap();
    expect(decision.spawn).toEqual(["bash"]);
  });
});
