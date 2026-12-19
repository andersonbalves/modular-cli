/**
 * Opt-in smoke test against the real Devin (`task devin:smoke`; never in CI): starts `devin acp`,
 * opens a session in a throwaway directory, sends one short prompt and expects `end_turn`.
 * It uses the person's Devin account and spends one small turn.
 */
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Writable } from "node:stream";
import { ClientSideConnection, ndJsonStream } from "@agentclientprotocol/sdk";

const executable = process.env["DEVIN_BIN"] ?? "devin";
const version = spawnSync(executable, ["--version"], { encoding: "utf8" });
if (version.error !== undefined) {
  console.error(`devin não encontrado (${executable}). Instale o Devin CLI ou defina DEVIN_BIN.`);
  process.exit(4);
}
const cwd = mkdtempSync(join(tmpdir(), "devin-smoke-"));
const child = spawn(executable, ["acp"], {
  cwd,
  stdio: ["pipe", "pipe", process.env["DEVIN_SMOKE_LOGS"] === undefined ? "ignore" : "inherit"],
});
const timer = setTimeout(() => {
  console.error("devin:smoke: sem end_turn em 180 s");
  child.kill("SIGKILL");
  process.exit(1);
}, 180_000);

let text = "";
const connection = new ClientSideConnection(
  () => ({
    sessionUpdate: async ({ update }) => {
      if (update.sessionUpdate === "agent_message_chunk" && update.content.type === "text") {
        text += update.content.text;
      }
    },
    requestPermission: async () => ({ outcome: { outcome: "cancelled" } }),
  }),
  ndJsonStream(
    Writable.toWeb(child.stdin) as WritableStream<Uint8Array>,
    Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>,
  ),
);

try {
  const init = await connection.initialize({ protocolVersion: 1, clientCapabilities: {} });
  const session = await connection.newSession({ cwd, mcpServers: [] });
  const result = await connection.prompt({
    sessionId: session.sessionId,
    prompt: [{ type: "text", text: "Responda apenas com a palavra ok." }],
  });
  console.log(
    JSON.stringify({
      devin: version.stdout.trim(),
      protocolVersion: init.protocolVersion,
      stopReason: result.stopReason,
      reply: text.trim().slice(0, 40),
    }),
  );
  process.exitCode = result.stopReason === "end_turn" ? 0 : 1;
} finally {
  clearTimeout(timer);
  child.kill();
  rmSync(cwd, { recursive: true, force: true });
}
