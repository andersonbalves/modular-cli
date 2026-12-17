import { describe, expect, test } from "vitest";
import { unexpectedFailure } from "./unexpected-failure.js";

describe("REQ-MOD-06 unexpected write failure", () => {
  test("keeps the cause and reports failed cleanup steps apart", () => {
    const cause = new Error("x");
    const error = unexpectedFailure("m", cause, ["staging", "lock"]);
    expect(error).toMatchObject({ category: "INTERNAL", code: "UNEXPECTED_FAILURE", cause });
    expect(error.details).toEqual({ cleanupFailures: "staging, lock" });
  });

  test("has no details when cleanup succeeded", () => {
    expect(unexpectedFailure("m", 1).details).toBeUndefined();
    expect(unexpectedFailure("m", 1, []).details).toBeUndefined();
  });
});
