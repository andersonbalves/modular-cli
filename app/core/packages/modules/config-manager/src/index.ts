import { defineAddon } from "@modular-cli/sdk";

/** Manifest of the configuration manager module. Its commands arrive with the `addon-lifecycle` change. */
export default defineAddon({
  id: "config-manager",
  name: "Gerenciador de configuração",
  version: "0.1.0",
  apiVersion: 1,
  description: "Consulta e altera a configuração da CLI.",
  commands: [],
});
