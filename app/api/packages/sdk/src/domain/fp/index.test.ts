import * as neverthrow from "neverthrow";
import * as tsPattern from "ts-pattern";
import { describe, expect, test } from "vitest";
import * as fp from "./index.js";

describe("D7 fp re-exports", () => {
  test.each([
    "Result",
    "ResultAsync",
    "ok",
    "err",
    "okAsync",
    "errAsync",
    "safeTry",
    "fromPromise",
    "fromThrowable",
  ] as const)("%s is the dependency's own export", (name) => {
    expect((fp as Record<string, unknown>)[name]).toBe(
      (neverthrow as Record<string, unknown>)[name],
    );
  });

  test.each(["match", "P"] as const)("%s is the dependency's own export", (name) => {
    expect((fp as Record<string, unknown>)[name]).toBe(
      (tsPattern as Record<string, unknown>)[name],
    );
  });

  test("the main entry exposes the same references", async () => {
    const main = await import("@modular-cli/sdk");
    expect(main.ok).toBe(neverthrow.ok);
    expect(main.match).toBe(tsPattern.match);
  });
});
