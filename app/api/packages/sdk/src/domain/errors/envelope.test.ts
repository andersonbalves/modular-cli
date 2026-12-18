import { err, ok } from "neverthrow";
import { describe, expect, test } from "vitest";
import { cliError } from "./cli-error.js";
import { exitCodeOfOutcome, toEnvelope } from "./envelope.js";

describe("REQ-ERR-08 JSON envelope", () => {
  test("REQ-PRES-02 blocks never enter the envelope", () => {
    const envelope = toEnvelope(
      ok({ data: { n: 1 }, blocks: [{ kind: "text", text: "Pronto." }] }),
      "skills",
    );
    expect(envelope).toEqual({ schemaVersion: 1, ok: true, data: { n: 1 } });
    expect(JSON.stringify(envelope)).not.toContain("blocks");
  });

  test("success envelope", () => {
    expect(toEnvelope(ok({ data: { n: 1 } }), "skills")).toEqual({
      schemaVersion: 1,
      ok: true,
      data: { n: 1 },
    });
    expect(toEnvelope(ok({ data: null }), "skills")).toEqual({
      schemaVersion: 1,
      ok: true,
      data: null,
    });
  });

  test("failure envelope carries source and exit code 4", () => {
    const outcome = err(
      cliError.notFound("SKILL_NOT_FOUND", "Skill não encontrada.", { hint: "Use list." }),
    );
    expect(toEnvelope(outcome, "skills")).toEqual({
      schemaVersion: 1,
      ok: false,
      error: {
        category: "NOT_FOUND",
        code: "SKILL_NOT_FOUND",
        message: "Skill não encontrada.",
        hint: "Use list.",
        source: "skills",
      },
    });
    expect(exitCodeOfOutcome(outcome)).toBe(4);
  });

  test("success exits 0", () => {
    expect(exitCodeOfOutcome(ok({ data: 1 }))).toBe(0);
  });
});

describe("REQ-ERR-09 redaction", () => {
  test("cause, stack and recoverable are dropped", () => {
    const cause = new Error("segredo");
    const outcome = err(
      cliError.internal("UNEXPECTED_FAILURE", "Erro inesperado em skills.", { cause }),
    );
    const text = JSON.stringify(toEnvelope(outcome, "skills"));
    expect(text).not.toContain("cause");
    expect(text).not.toContain("segredo");
    expect(text).not.toContain("stack");
    expect(text).not.toContain("recoverable");
  });

  test("non-primitive details are omitted, and an empty remainder drops the field", () => {
    const polluted = cliError.validation("X", "m", {
      details: { ok: "a", n: 1, b: false, o: { deep: 1 }, f: () => 1, nan: Number.NaN } as never,
    });
    const envelope = toEnvelope(err(polluted), "host");
    expect(envelope.ok === false && envelope.error.details).toEqual({ ok: "a", n: 1, b: false });
    const onlyBad = cliError.validation("X", "m", { details: { o: {} } as never });
    expect(toEnvelope(err(onlyBad), "host")).not.toHaveProperty("error.details");
  });
});
