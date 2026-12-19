import { spawn } from "node:child_process";
import { join } from "node:path";
import { Readable, Writable } from "node:stream";
import { ClientSideConnection, ndJsonStream } from "@agentclientprotocol/sdk";
import { describe, expect, test } from "vitest";

describe("REQ-GIF-07 demo agent", () => {
  test("demo/devin acp answers initialize, session/new and a prompt with an edit, its permission and an answer", async () => {
    const child = spawn(join(import.meta.dirname, "devin"), ["acp"], {
      stdio: ["pipe", "pipe", "inherit"],
    });
    const updates: string[] = [];
    const permissions: string[] = [];
    const connection = new ClientSideConnection(
      () => ({
        sessionUpdate: async ({ update }) => {
          updates.push(update.sessionUpdate);
        },
        requestPermission: async (request) => {
          permissions.push(request.toolCall.title ?? "");
          return { outcome: { outcome: "selected", optionId: "allow_once" } };
        },
      }),
      ndJsonStream(
        Writable.toWeb(child.stdin) as WritableStream<Uint8Array>,
        Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>,
      ),
    );
    try {
      const init = await connection.initialize({ protocolVersion: 1, clientCapabilities: {} });
      expect(init.protocolVersion).toBe(1);
      const session = await connection.newSession({ cwd: "/work", mcpServers: [] });
      expect(session.modes?.currentModeId).toBe("normal");
      const result = await connection.prompt({
        sessionId: session.sessionId,
        prompt: [{ type: "text", text: "adicione uma seção de uso ao README" }],
      });
      expect(result.stopReason).toBe("end_turn");
      expect(permissions).toEqual(["Edit README.md"]);
      expect(updates).toEqual(
        expect.arrayContaining([
          "agent_thought_chunk",
          "tool_call",
          "tool_call_update",
          "agent_message_chunk",
        ]),
      );
    } finally {
      child.kill();
    }
  }, 20_000);
});
