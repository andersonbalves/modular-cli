import { defineAddon, defineCommand, tuiWhenFlag, tuiWhenInteractive } from "@modular-cli/sdk";

/** Manifest of the configuration manager module (REQ-CFG-01..05). */
export default defineAddon({
  id: "config-manager",
  name: "Gerenciador de configuração",
  version: "0.1.0",
  apiVersion: 1,
  description: "Consulta e altera a configuração da CLI.",
  commands: [
    defineCommand({
      path: ["config", "show"],
      summary: "Exibe as configurações efetivas da CLI e a origem de cada valor",
      options: [
        { name: "interactive", description: "Abrir visualização interativa", type: "boolean" },
      ],
      resolveMode: tuiWhenFlag("interactive"),
      loadHeadless: async () =>
        (await import("./adapters/inbound/config-manager.handlers.js")).showHandler,
      loadTui: () => import("./tui/config/ConfigView.js"),
    }),
    defineCommand({
      path: ["config", "get"],
      summary: "Exibe o valor efetivo de uma configuração da CLI",
      args: [
        { name: "key", description: "Chave da configuração (ex.: cli.theme)", required: true },
      ],
      loadHeadless: async () =>
        (await import("./adapters/inbound/config-manager.handlers.js")).getHandler,
    }),
    defineCommand({
      path: ["config", "set"],
      summary: "Altera uma configuração em config.yaml preservando comentários",
      args: [
        { name: "key", description: "Chave da configuração", required: true },
        { name: "value", description: "Novo valor", required: true },
      ],
      loadHeadless: async () =>
        (await import("./adapters/inbound/config-manager.handlers.js")).setHandler,
    }),
    defineCommand({
      path: ["config", "addon"],
      summary: "Consulta ou altera configurações e segredos de um addon",
      args: [
        { name: "id", description: "Identificador do addon", required: true },
        { name: "action", description: "Ação opcional: set" },
        { name: "key", description: "Nome do campo" },
        { name: "value", description: "Valor do campo" },
      ],
      loadHeadless: async () =>
        (await import("./adapters/inbound/config-manager.handlers.js")).addonConfigHandler,
    }),
    defineCommand({
      path: ["config", "reset"],
      summary: "Redefine config.yaml para os padrões salvando um backup",
      options: [
        { name: "yes", description: "Confirma a redefinição sem perguntar", type: "boolean" },
      ],
      resolveMode: (input, env) =>
        input.options["yes"] === true ? "headless" : tuiWhenInteractive(input, env),
      loadHeadless: async () =>
        (await import("./adapters/inbound/config-manager.handlers.js")).resetHandler,
      loadTui: () => import("./tui/config/ConfigResetView.js"),
    }),
  ],
});
