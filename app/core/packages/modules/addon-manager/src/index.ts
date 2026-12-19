import {
  defineAddon,
  defineCommand,
  tuiWhenInteractive,
  tuiWhenMissingArgs,
} from "@modular-cli/sdk";

/** Manifest of the addon manager module (D11, REQ-INST-01..14, REQ-ADM-01..03, REQ-SCAF-01..03). */
export default defineAddon({
  id: "addon-manager",
  name: "Gerenciador de addons",
  version: "0.1.0",
  apiVersion: 1,
  description: "Instala, atualiza, administra e cria addons.",
  commands: [
    defineCommand({
      path: ["addon", "install"],
      summary: "Instala um addon a partir do registry ou de um arquivo .tgz",
      args: [
        { name: "spec", description: "Pacote (nome[@faixa|tag]) ou caminho .tgz", required: true },
      ],
      options: [
        { name: "registry", description: "URL de registry para esta operação", type: "string" },
        {
          name: "trust",
          description: "Confirma instalação de addon da comunidade",
          type: "boolean",
        },
        {
          name: "grant-env",
          description: "Variáveis de ambiente concedidas (separadas por vírgula)",
          type: "string",
        },
        {
          name: "grant-spawn",
          description: "Executáveis que o addon pode iniciar (separados por vírgula)",
          type: "string",
        },
      ],
      resolveMode: tuiWhenInteractive,
      loadHeadless: async () =>
        (await import("./adapters/inbound/addon-manager.handlers.js")).installHandler,
      loadTui: () => import("./tui/install-progress/InstallProgressView.js"),
    }),
    defineCommand({
      path: ["addon", "update"],
      summary: "Atualiza um ou todos os addons instalados do registry",
      args: [
        { name: "package", description: "Nome do pacote (opcional; sem valor atualiza todos)" },
      ],
      options: [
        { name: "registry", description: "URL de registry para esta operação", type: "string" },
        {
          name: "trust",
          description: "Confirma atualização de addon da comunidade",
          type: "boolean",
        },
        {
          name: "grant-env",
          description: "Novas variáveis de ambiente concedidas",
          type: "string",
        },
        {
          name: "grant-spawn",
          description: "Novos executáveis que o addon pode iniciar",
          type: "string",
        },
      ],
      resolveMode: tuiWhenInteractive,
      loadHeadless: async () =>
        (await import("./adapters/inbound/addon-manager.handlers.js")).updateHandler,
      loadTui: () => import("./tui/install-progress/UpdateProgressView.js"),
    }),
    defineCommand({
      path: ["addon", "uninstall"],
      summary: "Remove um addon instalado",
      args: [{ name: "package", description: "Nome do pacote", required: true }],
      loadHeadless: async () =>
        (await import("./adapters/inbound/addon-manager.handlers.js")).uninstallHandler,
    }),
    defineCommand({
      path: ["addon", "rollback"],
      summary: "Restaura a geração anterior do addon home",
      loadHeadless: async () =>
        (await import("./adapters/inbound/addon-manager.handlers.js")).rollbackHandler,
    }),
    defineCommand({
      path: ["addon", "list"],
      summary: "Lista módulos, built-ins e addons instalados",
      loadHeadless: async () =>
        (await import("./adapters/inbound/addon-manager.handlers.js")).listHandler,
    }),
    defineCommand({
      path: ["addon", "enable"],
      summary: "Habilita um addon instalado",
      args: [{ name: "package", description: "Nome do pacote", required: true }],
      loadHeadless: async () =>
        (await import("./adapters/inbound/addon-manager.handlers.js")).enableHandler,
    }),
    defineCommand({
      path: ["addon", "disable"],
      summary: "Desabilita um addon instalado",
      args: [{ name: "package", description: "Nome do pacote", required: true }],
      loadHeadless: async () =>
        (await import("./adapters/inbound/addon-manager.handlers.js")).disableHandler,
    }),
    defineCommand({
      path: ["addon", "permissions"],
      summary: "Consulta ou altera permissões concedidas a um addon",
      args: [{ name: "package", description: "Nome do pacote", required: true }],
      options: [
        { name: "grant-env", description: "Variáveis de ambiente a conceder", type: "string" },
        { name: "revoke-env", description: "Variáveis de ambiente a revogar", type: "string" },
        { name: "grant-spawn", description: "Executáveis a conceder", type: "string" },
        { name: "revoke-spawn", description: "Executáveis a revogar", type: "string" },
      ],
      loadHeadless: async () =>
        (await import("./adapters/inbound/addon-manager.handlers.js")).permissionsHandler,
    }),
    defineCommand({
      path: ["init", "addon"],
      summary: "Cria um novo projeto de addon pronto para desenvolvimento",
      args: [{ name: "directory", description: "Diretório de destino" }],
      options: [
        { name: "id", description: "Identificador do addon", type: "string" },
        { name: "package", description: "Nome do pacote npm", type: "string" },
        { name: "description", description: "Descrição do addon", type: "string" },
        { name: "prefix", description: "Prefixo de comando do addon", type: "string" },
      ],
      resolveMode: tuiWhenMissingArgs(["directory"]),
      loadHeadless: async () =>
        (await import("./adapters/inbound/addon-manager.handlers.js")).initAddonHandler,
      loadTui: () => import("./tui/init-addon/InitAddonWizard.js"),
    }),
  ],
});
