import type { ProcessHandle } from "@modular-cli/sdk";
import { describe, expect, test } from "vitest";
import { connectAcp } from "./acp-connection.js";

const handleOf = (lines: string[]): ProcessHandle => {
  const bytes = new TextEncoder().encode(lines.join("\n") + "\n");
  return {
    stdout: (async function* () {
      yield bytes;
    })(),
    stderrLines: (async function* () {})(),
    write: () => Promise.resolve(),
    end: () => Promise.resolve(),
    exited: new Promise(() => undefined),
    kill: () => undefined,
  } as unknown as ProcessHandle;
};

describe("REQ-AGENT-12 connectAcp", () => {
  test("malformed lines and updates are dropped with a content-free note", async () => {
    const notes: string[] = [];
    const updates: string[] = [];
    connectAcp(
      handleOf([
        "{not json",
        JSON.stringify({
          jsonrpc: "2.0",
          method: "session/update",
          params: { sessionId: "s", update: "segredo" },
        }),
        JSON.stringify({
          jsonrpc: "2.0",
          method: "session/update",
          params: { sessionId: "s", update: { sessionUpdate: "plan", entries: [] } },
        }),
      ]),
      {
        sessionUpdate: (id) => updates.push(id),
        requestPermission: () => Promise.resolve({ outcome: { outcome: "cancelled" } }),
        debug: (note) => notes.push(note),
      },
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(notes).toEqual(["linha JSON inválida", "session/update malformado"]);
    expect(updates).toEqual(["s"]);
    expect(notes.join()).not.toContain("segredo");
  });
});
