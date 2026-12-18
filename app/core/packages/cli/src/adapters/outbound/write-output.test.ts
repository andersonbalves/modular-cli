import { cliError, err, ok } from "@modular-cli/sdk";
import { describe, expect, test, vi } from "vitest";
import { writeOutcome } from "./write-output.js";

const writers = () => ({ stdout: vi.fn(), stderr: vi.fn() });

describe("REQ-CMD-06/07 output", () => {
  test("writes success to stdout and failure to stderr for people", () => {
    const out = writers();
    writeOutcome(out, ok({ data: null, blocks: [{ kind: "text", text: "done" }] }), "a", false);
    writeOutcome(out, err(cliError.internal("E", "boom")), "a", false);
    expect(out.stdout).toHaveBeenCalledExactlyOnceWith("done\n");
    expect(out.stderr.mock.calls[0]?.[0]).toContain("boom");
  });

  test("uses the presentation it is given for blocks", () => {
    const out = writers();
    writeOutcome(out, ok({ data: null, blocks: [{ kind: "text", text: "oi" }] }), "a", false, {
      width: 80,
      paint: (segment) => `<${segment.text}>`,
    });
    expect(out.stdout).toHaveBeenCalledExactlyOnceWith("<oi>\n");
  });

  test("blocks never enter the envelope (REQ-PRES-02)", () => {
    const out = writers();
    writeOutcome(out, ok({ data: { a: 1 }, blocks: [{ kind: "text", text: "oi" }] }), "a", true);
    const envelope = JSON.parse(out.stdout.mock.calls[0]?.[0] as string);
    expect(envelope).toMatchObject({ ok: true, data: { a: 1 } });
    expect(JSON.stringify(envelope)).not.toContain("blocks");
  });

  test("writes one envelope to stdout with --json, even on failure", () => {
    const out = writers();
    writeOutcome(out, err(cliError.internal("E", "boom")), "a", true);
    expect(out.stderr).not.toHaveBeenCalled();
    expect(JSON.parse(out.stdout.mock.calls[0]?.[0] as string)).toMatchObject({ ok: false });
  });
});
