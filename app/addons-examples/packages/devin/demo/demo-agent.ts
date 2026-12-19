/**
 * A scripted ACP agent that stands in for `devin acp` when the documentation records the addon's demo
 * (REQ-GIF-07). It answers like the recorded Devin traffic (modes, model, commands, a thought, an edit
 * with a diff and its permission, a Markdown answer) and never touches the network or an account.
 * Started through `demo/devin`, which the capture puts first on `PATH`.
 */
import { Readable, Writable } from "node:stream";
import {
  AgentSideConnection,
  ndJsonStream,
  type Agent,
  type SessionNotification,
} from "@agentclientprotocol/sdk";

const SESSION = "demo";
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const ANSWER = [
  "Adicionei a seção **Uso** ao `README.md`:\n\n",
  "- `pnpm install` instala as dependências;\n",
  "- `pnpm start` sobe o servidor em `localhost:3000`.\n\n",
  "Quer que eu adicione também um exemplo de configuração?",
];

export const demoAgent = (connection: AgentSideConnection): Agent => {
  let cancelled = false;
  const update = (sessionUpdate: SessionNotification["update"]) =>
    connection.sessionUpdate({ sessionId: SESSION, update: sessionUpdate });
  return {
    initialize: async () => ({
      protocolVersion: 1,
      agentCapabilities: { loadSession: false },
      authMethods: [],
    }),
    newSession: async () => {
      setTimeout(
        () =>
          void update({
            sessionUpdate: "available_commands_update",
            availableCommands: [
              { name: "review", description: "Revisa as mudanças" },
              { name: "plan", description: "Planeja antes de editar" },
            ],
          }),
        10,
      );
      return {
        sessionId: SESSION,
        modes: {
          availableModes: [
            { id: "normal", name: "Code" },
            { id: "accept-edits", name: "Accept edits" },
            { id: "plan", name: "Plan" },
          ],
          currentModeId: "normal",
        },
        configOptions: [
          {
            id: "model",
            name: "Modelo",
            category: "model",
            type: "select",
            currentValue: "swe-1.5",
            options: [
              { value: "swe-1.5", name: "SWE-1.5" },
              { value: "swe-2-flash", name: "SWE-2 Flash" },
            ],
          },
        ],
      };
    },
    authenticate: async () => ({}),
    setSessionMode: async () => ({}),
    cancel: async () => {
      cancelled = true;
    },
    prompt: async () => {
      cancelled = false;
      await update({
        sessionUpdate: "agent_thought_chunk",
        content: { type: "text", text: "Vou ler o README e propor a seção de uso." },
      });
      await pause(600);
      await update({
        sessionUpdate: "tool_call",
        toolCallId: "read-1",
        title: "Read README.md",
        kind: "read",
        status: "completed",
        locations: [{ path: "README.md" }],
      });
      await pause(500);
      const diff = {
        type: "diff" as const,
        path: "README.md",
        oldText: "# loja\n\nAPI da loja.\n",
        newText: "# loja\n\nAPI da loja.\n\n## Uso\n\n    pnpm install\n    pnpm start\n",
      };
      await update({
        sessionUpdate: "tool_call",
        toolCallId: "edit-1",
        title: "Edit README.md",
        kind: "edit",
        status: "pending",
        locations: [{ path: "README.md" }],
        content: [diff],
      });
      const answer = await connection.requestPermission({
        sessionId: SESSION,
        toolCall: { toolCallId: "edit-1", title: "Edit README.md", kind: "edit" },
        options: [
          { optionId: "allow_once", name: "Permitir uma vez", kind: "allow_once" },
          { optionId: "accept_edits", name: "Aceitar edições", kind: "allow_always" },
          { optionId: "reject", name: "Rejeitar", kind: "reject_once" },
        ],
      });
      const allowed = answer.outcome.outcome === "selected" && answer.outcome.optionId !== "reject";
      await update({
        sessionUpdate: "tool_call_update",
        toolCallId: "edit-1",
        status: allowed ? "completed" : "failed",
      });
      if (!allowed || cancelled) return { stopReason: cancelled ? "cancelled" : "end_turn" };
      for (const piece of ANSWER) {
        await pause(350);
        await update({
          sessionUpdate: "agent_message_chunk",
          content: { type: "text", text: piece },
        });
      }
      return { stopReason: "end_turn" };
    },
  } as Agent;
};

if (process.argv[2] === "acp") {
  new AgentSideConnection(
    demoAgent,
    ndJsonStream(
      Writable.toWeb(process.stdout) as WritableStream<Uint8Array>,
      Readable.toWeb(process.stdin) as ReadableStream<Uint8Array>,
    ),
  );
} else if (process.argv[2] === "--version") {
  process.stdout.write("devin demo (agente roteirizado da documentação)\n");
}
