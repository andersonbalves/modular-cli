import { describe, expect, test } from "vitest";
import { reserve } from "./prepared-handle.js";

const OWNER = "owner";

describe("REQ-MOD-06 prepared handle ownership", () => {
  test("an unknown handle cannot be committed but can be aborted", () => {
    expect(reserve("prep-9", undefined, OWNER, "commit")._unsafeUnwrapErr().code).toBe(
      "INVALID_PREPARED_OPERATION",
    );
    expect(reserve("prep-9", undefined, OWNER, "abort")._unsafeUnwrap()).toEqual({ kind: "noop" });
  });
});
