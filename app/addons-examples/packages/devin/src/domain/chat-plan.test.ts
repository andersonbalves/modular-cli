import { describe, expect, test } from "vitest";
import { planChat } from "./chat-plan.js";

const input = (args: Record<string, unknown> = {}, options: Record<string, unknown> = {}) =>
  ({ args, options }) as never;

describe("REQ-DEVIN-02/03 planChat", () => {
  test("no options: a new session with `devin acp` from PATH", () => {
    expect(planChat(input(), undefined)._unsafeUnwrap()).toEqual({
      start: { executable: "devin", args: ["acp"] },
      open: { kind: "new" },
    });
  });

  test("the words of the prompt become the first turn", () => {
    const plan = planChat(input({ prompt: ["explique", "este", "repositório"] }), undefined);
    expect(plan._unsafeUnwrap().initialPrompt).toBe("explique este repositório");
  });

  test("--resume without a value opens the picker; with a value loads that session", () => {
    expect(planChat(input({}, { resume: true }), undefined)._unsafeUnwrap().open).toEqual({
      kind: "pick",
    });
    expect(planChat(input({}, { resume: "s1" }), undefined)._unsafeUnwrap().open).toEqual({
      kind: "load",
      sessionId: "s1",
    });
    expect(planChat(input({}, { continue: true }), undefined)._unsafeUnwrap().open).toEqual({
      kind: "continue",
    });
  });

  test("--continue with --resume fails naming both options", () => {
    const error = planChat(
      input({}, { continue: true, resume: "s1" }),
      undefined,
    )._unsafeUnwrapErr();
    expect(error).toMatchObject({ category: "VALIDATION", code: "INVALID_ARGUMENT" });
    expect(error.message).toContain("--continue");
    expect(error.message).toContain("--resume");
  });

  test("--model goes to `devin acp`; binaryPath becomes the spawn path", () => {
    expect(
      planChat(input({}, { model: "swe-1.5" }), " /opt/devin/bin/devin ")._unsafeUnwrap().start,
    ).toEqual({
      executable: "devin",
      args: ["acp", "--model", "swe-1.5"],
      path: "/opt/devin/bin/devin",
    });
  });
});
