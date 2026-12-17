import { defineAddon, defineCommand } from "@modular-cli/sdk";

export default defineAddon({
  id: "auth-manager",
  name: "Gerenciador de sessão",
  version: "0.1.0",
  apiVersion: 1,
  description: "Gerencia a sessão do usuário.",
  commands: [
    defineCommand({
      path: ["login"],
      summary: "Inicia uma sessão",
      loadHeadless: async () =>
        (await import("./adapters/inbound/auth-manager.handlers.js")).loginHandler,
    }),
    defineCommand({
      path: ["logout"],
      summary: "Encerra a sessão",
      loadHeadless: async () =>
        (await import("./adapters/inbound/auth-manager.handlers.js")).logoutHandler,
    }),
    defineCommand({
      path: ["auth", "status"],
      summary: "Exibe o estado da sessão",
      loadHeadless: async () =>
        (await import("./adapters/inbound/auth-manager.handlers.js")).statusHandler,
    }),
  ],
});
