import { defineAddon } from "@modular-cli/sdk";

/** Manifest of the addon manager module. Its commands arrive with the `addon-lifecycle` change. */
export default defineAddon({
  id: "addon-manager",
  name: "Gerenciador de addons",
  version: "0.1.0",
  apiVersion: 1,
  description: "Instala, atualiza e remove addons.",
  commands: [],
});
