import { createTestContext } from "@modular-cli/sdk/testing";
import { describe, expect, test } from "vitest";
import { DEVIN_NOT_FOUND_HINT, withDevinHints } from "./devin-hints.js";

describe("REQ-DEVIN-03 withDevinHints", () => {
  test("a missing executable gets the install and binaryPath hint", async () => {
    const context = createTestContext({ process: () => ({ failure: "executableNotFound" }) });
    const error = (
      await withDevinHints(context.process).spawn("devin", ["acp"])
    )._unsafeUnwrapErr();
    expect(error.code).toBe("EXECUTABLE_NOT_FOUND");
    expect(error.hint).toBe(DEVIN_NOT_FOUND_HINT);
    expect(error.hint).toContain("binaryPath");
  });

  test("other failures keep their own hint", async () => {
    const context = createTestContext({ process: () => ({ exit: { code: 0 } }) });
    const port = withDevinHints(context.process);
    const denied = (await port.spawn("devin", [], { path: "/opt/x/bash" }))._unsafeUnwrapErr();
    expect(denied.code).toBe("CAPABILITY_DENIED");
    expect(denied.hint).not.toBe(DEVIN_NOT_FOUND_HINT);
  });
});
