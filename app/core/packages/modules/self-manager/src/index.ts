import { defineAddon, defineCommand } from "@modular-cli/sdk";

export default defineAddon({
  id: "self-manager",
  name: "Gerenciador da CLI",
  version: "0.1.0",
  apiVersion: 1,
  description: "Atualiza, inspeciona e desinstala a CLI.",
  commands: [
    defineCommand({
      path: ["self", "update"],
      summary: "Atualiza a CLI",
      options: [
        { name: "version", description: "Versão desejada", type: "string" },
        { name: "channel", description: "Canal latest ou dev", type: "string" },
      ],
      loadHeadless: async () => (await import("./handlers.js")).updateHandler,
    }),
    defineCommand({
      path: ["self", "rollback"],
      summary: "Restaura a versão anterior",
      loadHeadless: async () => (await import("./handlers.js")).rollbackHandler,
    }),
    defineCommand({
      path: ["self", "status"],
      summary: "Exibe a instalação",
      loadHeadless: async () => (await import("./handlers.js")).statusHandler,
    }),
    defineCommand({
      path: ["self", "uninstall"],
      summary: "Desinstala a CLI",
      options: [
        { name: "yes", description: "Confirma a desinstalação", type: "boolean" },
        { name: "purge", description: "Remove também os dados do usuário", type: "boolean" },
      ],
      loadHeadless: async () => (await import("./handlers.js")).uninstallHandler,
    }),
  ],
});
