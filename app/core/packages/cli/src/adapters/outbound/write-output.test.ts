import { cliError, err, ok } from "@modular-cli/sdk";
import { describe, expect, test, vi } from "vitest";
import { writeOutcome } from "./write-output.js";

const writers = () => ({ stdout: vi.fn(), stderr: vi.fn() });

describe("REQ-CMD-06/07 output", () => {
  test("writes success to stdout and failure to stderr for people", () => {
    const out = writers();
    writeOutcome(out, ok({ message: "done", data: null }), "a", false);
    writeOutcome(out, err(cliError.internal("E", "boom")), "a", false);
    expect(out.stdout).toHaveBeenCalledExactlyOnceWith("done\n");
    expect(out.stderr.mock.calls[0]?.[0]).toContain("boom");
  });

  test("writes one envelope to stdout with --json, even on failure", () => {
    const out = writers();
    writeOutcome(out, err(cliError.internal("E", "boom")), "a", true);
    expect(out.stderr).not.toHaveBeenCalled();
    expect(JSON.parse(out.stdout.mock.calls[0]?.[0] as string)).toMatchObject({ ok: false });
  });
});
