import { defineAddon, defineCommand } from "@modular-cli/sdk";

export default defineAddon({
  id: "self-manager",
  name: "Gerenciador da CLI",
  version: "0.1.0",
  apiVersion: 1,
  description: "Atualiza, inspeciona e desinstala a CLI.",
  commands: [
    defineCommand({
      path: ["self", "doctor"],
      summary: "Verifica a saúde da CLI sem alterar nada",
      examples: ["modular-cli self doctor --json"],
      loadHeadless: async () => (await import("./self-manager.handlers.js")).doctorHandler,
    }),
    defineCommand({
      path: ["self", "commands"],
      summary: "Lista os comandos disponíveis",
      examples: ["modular-cli self commands --json"],
      loadHeadless: async () => (await import("./self-manager.handlers.js")).commandsHandler,
    }),
    defineCommand({
      path: ["self", "describe"],
      summary: "Descreve um comando",
      args: [{ name: "path", description: "Caminho do comando", required: true, variadic: true }],
      examples: ["modular-cli self describe self update"],
      loadHeadless: async () => (await import("./self-manager.handlers.js")).describeHandler,
    }),
    defineCommand({
      path: ["self", "update"],
      summary: "Atualiza a CLI",
      options: [
        { name: "version", description: "Versão desejada", type: "string" },
        { name: "channel", description: "Canal latest ou dev", type: "string" },
      ],
      loadHeadless: async () => (await import("./self-manager.handlers.js")).updateHandler,
    }),
    defineCommand({
      path: ["self", "rollback"],
      summary: "Restaura a versão anterior",
      loadHeadless: async () => (await import("./self-manager.handlers.js")).rollbackHandler,
    }),
    defineCommand({
      path: ["self", "status"],
      summary: "Exibe a instalação",
      loadHeadless: async () => (await import("./self-manager.handlers.js")).statusHandler,
    }),
    defineCommand({
      path: ["self", "uninstall"],
      summary: "Desinstala a CLI",
      options: [
        { name: "yes", description: "Confirma a desinstalação", type: "boolean" },
        { name: "purge", description: "Remove também os dados do usuário", type: "boolean" },
      ],
      loadHeadless: async () => (await import("./self-manager.handlers.js")).uninstallHandler,
    }),
  ],
});
