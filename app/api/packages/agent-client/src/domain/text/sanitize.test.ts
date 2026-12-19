import { describe, expect, test } from "vitest";
import { sanitizeAgentText } from "./sanitize.js";

describe("REQ-AGENT-12 sanitizeAgentText", () => {
  test("a screen-clearing sequence is removed", () => {
    expect(sanitizeAgentText("a\u001b[2J\u001b[Hb")).toBe("ab");
  });

  test("OSC and bare escapes are removed, newline and tab stay", () => {
    expect(sanitizeAgentText("x\u001b]0;título\u0007y\u001bz\n\t")).toBe("xy\n\t");
  });

  test("removal cannot assemble a new sequence", () => {
    expect(sanitizeAgentText("\u001b\u0001[2J")).not.toContain("\u001b");
  });
});
