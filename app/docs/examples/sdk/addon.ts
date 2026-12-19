import { defineAddon, ok } from "@modular-cli/sdk";

export default defineAddon({
  id: "skills",
  name: "Skills",
  version: "0.1.0",
  apiVersion: 1,
  description: "Lista e instala skills",
  permissions: { auth: true, env: ["SKILLS_TOKEN"] },
  configFields: [{ key: "baseUrl", description: "URL base do catálogo", type: "string" }],
  commands: [
    {
      path: ["skills", "list"],
      summary: "Lista as skills",
      loadHeadless: async () => ({ execute: () => ok({ data: [] }) }),
    },
  ],
});
