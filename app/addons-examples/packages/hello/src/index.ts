import { defineAddon, defineCommand, tuiWhenMissingArgs } from "@modular-cli/sdk";

export default defineAddon({
  id: "hello",
  name: "Hello",
  version: "0.1.0",
  apiVersion: 1,
  description: "Addon de exemplo que cumprimenta.",
  commandPrefix: "hello",
  commands: [
    defineCommand({
      path: ["hello", "say"],
      summary: "Cumprimenta um nome",
      args: [{ name: "name", description: "Nome (padrão: mundo)" }],
      examples: ["modular-cli hello say Ana"],
      loadHeadless: async () => (await import("./adapters/inbound/hello.handlers.js")).sayHandler,
    }),
    defineCommand({
      path: ["hello", "ask"],
      summary: "Pergunta o nome e cumprimenta",
      args: [{ name: "name", description: "Nome; sem ele, abre a tela interativa" }],
      examples: ["modular-cli hello ask", "modular-cli hello ask Ana --json"],
      resolveMode: tuiWhenMissingArgs(["name"]),
      loadHeadless: async () => (await import("./adapters/inbound/hello.handlers.js")).askHandler,
      loadTui: () => import("./tui/AskView.js"),
    }),
  ],
});
