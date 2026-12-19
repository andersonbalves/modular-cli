import { defineAddon, defineCommand } from "@modular-cli/sdk";

export default defineAddon({
  id: "devin",
  name: "Devin",
  version: "0.2.0",
  apiVersion: 1,
  description: "Converse com o Devin (devin acp) na TUI da CLI.",
  commandPrefix: "devin",
  permissions: { spawn: ["devin"] },
  configFields: [
    {
      key: "binaryPath",
      description: "Caminho absoluto do executável devin; sem ele, usa o devin do PATH",
      type: "string",
    },
  ],
  commands: [
    defineCommand({
      path: ["devin"],
      summary: "Abre uma conversa com o Devin",
      description:
        "Inicia `devin acp` e mostra a conversa na TUI da CLI: Markdown, chamadas de ferramenta, diffs, pedidos de permissão, modos e modelos.",
      examples: [
        "modular-cli devin",
        "modular-cli devin -- explique este repositório",
        "modular-cli devin --resume",
        "modular-cli devin --model swe-1.5",
      ],
      args: [{ name: "prompt", description: "Primeira mensagem da conversa", variadic: true }],
      options: [
        { name: "continue", description: "Continua a sessão mais recente", type: "boolean" },
        {
          name: "resume",
          description: "Retoma uma sessão; sem valor, abre a lista de sessões",
          type: "string",
          valueOptional: true,
        },
        { name: "model", description: "Modelo usado pelo Devin", type: "string" },
      ],
      loadTui: async () => {
        const [{ createView }, { listLocalEntries }] = await Promise.all([
          import("./tui/DevinView.js"),
          import("./adapters/outbound/local-entries.js"),
        ]);
        return { View: createView(listLocalEntries), fullScreen: true };
      },
    }),
  ],
});
