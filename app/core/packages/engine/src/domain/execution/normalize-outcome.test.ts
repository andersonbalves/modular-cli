import { cliError, err, ok } from "@modular-cli/sdk";
import { describe, expect, test } from "vitest";
import { normalizeReturned, normalizeThrown } from "./normalize-outcome.js";

describe("REQ-EXEC-06 normalizeReturned", () => {
  test("a valid success passes through", () => {
    const output = { data: { a: 1 } };
    expect(normalizeReturned(ok(output), "skills")).toEqual({ result: ok(output) });
  });

  test("valid blocks are kept as a clean copy (REQ-PRES-01)", () => {
    const blocks = [{ kind: "status", level: "success", text: "ok" }];
    const result = normalizeReturned(ok({ data: 1, blocks }), "skills").result;
    expect(result._unsafeUnwrap()).toEqual({ data: 1, blocks });
  });

  test.each([
    ["an unknown kind", [{ kind: "banner", text: "x" }]],
    ["blocks that are not a list", "oops"],
    [
      "a table row with a key that is not a column",
      [{ kind: "table", columns: [{ key: "a", header: "A" }], rows: [{ b: 1 }] }],
    ],
  ])("%s is INTERNAL/INVALID_ADDON_OUTPUT naming the addon (REQ-PRES-03)", (_label, blocks) => {
    const normalized = normalizeReturned(ok({ data: 1, blocks }), "skills");
    const error = normalized.result._unsafeUnwrapErr();
    expect(error).toMatchObject({ category: "INTERNAL", code: "INVALID_ADDON_OUTPUT" });
    expect(error.message).toContain("skills");
    expect(normalized.audit).toBeUndefined();
  });

  test("a CliError failure passes through", () => {
    const failure = cliError.notFound("SKILL_NOT_FOUND", "x");
    const normalized = normalizeReturned(err(failure), "skills");
    expect(normalized.result._unsafeUnwrapErr()).toBe(failure);
    expect(normalized.audit).toBeUndefined();
  });

  test('err("boom") is UNEXPECTED_FAILURE with the addon as source and an audit event', () => {
    const normalized = normalizeReturned(err("boom"), "skills");
    const error = normalized.result._unsafeUnwrapErr();
    expect(error.category).toBe("INTERNAL");
    expect(error.code).toBe("UNEXPECTED_FAILURE");
    expect(error.message).toContain("skills");
    expect(normalized.audit).toBe("command.unhandled_crash");
  });

  test.each([
    ["undefined", undefined],
    ["a plain object", { data: 1 }],
    ["ok without data", ok({})],
    ["ok(undefined)", ok(undefined)],
  ])("%s is a crash", (_name, value) => {
    const normalized = normalizeReturned(value, "skills");
    expect(normalized.result._unsafeUnwrapErr().code).toBe("UNEXPECTED_FAILURE");
    expect(normalized.audit).toBe("command.unhandled_crash");
  });

  test("a Result from another copy of the library is recognized", () => {
    const foreign = { isOk: () => true, isErr: () => false, value: { data: [1] } };
    expect(normalizeReturned(foreign, "x").result.isOk()).toBe(true);
  });
});

describe("REQ-EXEC-06 normalizeThrown", () => {
  test("a thrown Error is a crash and the message never leaks", () => {
    const normalized = normalizeThrown(new Error("secret path /home/x"), "skills");
    const error = normalized.result._unsafeUnwrapErr();
    expect(error.code).toBe("UNEXPECTED_FAILURE");
    expect(error.message).not.toContain("/home/x");
    expect(normalized.audit).toBe("command.unhandled_crash");
  });

  test("a thrown CliError is a contract violation", () => {
    const normalized = normalizeThrown(cliError.validation("X", "bad"), "skills");
    expect(normalized.result._unsafeUnwrapErr().code).toBe("UNEXPECTED_FAILURE");
    expect(normalized.audit).toBe("addon.throw_violation");
  });

  test("non-Error throws are crashes too", () => {
    expect(normalizeThrown("text", "x").audit).toBe("command.unhandled_crash");
    expect(normalizeThrown(undefined, "x").result.isErr()).toBe(true);
  });
});
