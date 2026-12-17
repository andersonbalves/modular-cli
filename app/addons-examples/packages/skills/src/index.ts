import { defineAddon, defineCommand, tuiWhenFlag } from "@modular-cli/sdk";

export default defineAddon({
  id: "skills",
  name: "Skills",
  version: "0.1.0",
  apiVersion: 1,
  description: "Gerenciamento de skills de exemplo para modular-cli.",
  commandPrefix: "skills",
  commands: [
    defineCommand({
      path: ["list", "skill"],
      summary: "Lista as skills disponíveis",
      options: [
        { name: "interactive", description: "Abrir visualização interativa", type: "boolean" },
      ],
      resolveMode: tuiWhenFlag("interactive"),
      loadHeadless: async () =>
        (await import("./adapters/inbound/skills.handlers.js")).listSkillHandler,
      loadTui: () => import("./tui/SkillsView.js"),
    }),
    defineCommand({
      path: ["install", "skill"],
      summary: "Instala uma skill pelo nome",
      args: [{ name: "name", description: "Nome da skill", required: true }],
      loadHeadless: async () =>
        (await import("./adapters/inbound/skills.handlers.js")).installSkillHandler,
    }),
  ],
});
