import { defineAddon, defineCommand } from "@modular-cli/sdk";

export default defineAddon({
  id: "devin",
  name: "Devin",
  version: "0.1.0",
  apiVersion: 1,
  description: "Consulta sessões Devin usando auth.fetch.",
  commandPrefix: "devin",
  permissions: { auth: true },
  configFields: [
    {
      key: "baseUrl",
      description: "URL base da API Devin",
      type: "string",
    },
  ],
  commands: [
    defineCommand({
      path: ["devin", "sessions", "list"],
      summary: "Lista as sessões Devin",
      loadHeadless: async () =>
        (await import("./adapters/inbound/devin.handlers.js")).listSessionsHandler,
    }),
  ],
});
