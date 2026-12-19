import { describe, expect, test } from "vitest";
import type { TranscriptEntry } from "../transcript/transcript.js";
import { turnTelemetry } from "./telemetry.js";

describe("REQ-AGENT-13 turnTelemetry", () => {
  const entries = [
    { kind: "agent", id: "a", text: "segredo do usuário" },
    { kind: "thought", id: "b", text: "pensamento privado" },
    {
      kind: "toolCall",
      id: "t1",
      title: "cat /etc/passwd",
      status: "completed",
      toolKind: undefined,
      content: [],
      rawInput: { path: "/x" },
      locations: ["/x"],
    },
    {
      kind: "toolCall",
      id: "t2",
      title: "rm",
      status: "failed",
      toolKind: undefined,
      content: [],
      rawInput: undefined,
      locations: [],
    },
  ] satisfies TranscriptEntry[];

  test("counts and the stop reason only", () => {
    expect(turnTelemetry(entries, "end_turn", 1234.6)).toEqual({
      stopReason: "end_turn",
      durationMs: 1235,
      messages: 1,
      thoughts: 1,
      toolCalls: 2,
      toolCallsFailed: 1,
    });
  });

  test("no attribute carries any text from the entries", () => {
    const json = JSON.stringify(turnTelemetry(entries, "end_turn", 5));
    for (const secret of ["segredo", "privado", "passwd", "/x", "rm"])
      expect(json).not.toContain(secret);
  });
});
