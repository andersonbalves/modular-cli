import { ok } from "@modular-cli/sdk";

export default {
  id: "envy",
  name: "Envy",
  version: "1.0.0",
  apiVersion: 1,
  description: "Addon que declara variáveis de ambiente",
  permissions: { env: ["HOME", "SEGREDO_DO_TESTE"] },
  commands: [
    {
      path: ["envy", "ler"],
      summary: "Lê variáveis de ambiente",
      loadHeadless: async () => ({
        execute: (_input, context) =>
          ok({
            data: {
              home: context.config.getEnv("HOME") !== undefined,
              segredo: context.config.getEnv("SEGREDO_DO_TESTE") ?? null,
              outra: context.config.getEnv("OUTRA_VARIAVEL") ?? null,
            },
            blocks: [{ kind: "text", text: "lido" }],
          }),
      }),
    },
  ],
};
