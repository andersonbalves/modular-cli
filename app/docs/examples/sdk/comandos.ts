import { defineCommand, ok, tuiWhenMissingArgs } from "@modular-cli/sdk";

export const instalar = defineCommand({
  path: ["skills", "install"],
  summary: "Instala uma skill",
  description: "Baixa a skill do catálogo e a registra no projeto atual.",
  examples: ["modular-cli skills install lint", "modular-cli skills install lint --force"],
  args: [{ name: "nome", description: "Nome da skill", required: true }],
  options: [
    { name: "force", short: "f", description: "Substitui uma skill já instalada", type: "boolean" },
    { name: "tag", description: "Versão a instalar", type: "string" },
  ],
  // Sem o argumento, em um terminal, abre a tela; fora dele, o handler falha com VALIDATION.
  resolveMode: tuiWhenMissingArgs(["nome"]),
  loadHeadless: async () => ({
    execute: (input) => ok({ data: { nome: input.args["nome"] ?? null } }),
  }),
  loadTui: async () => ({
    View: ({ onExit }) => {
      onExit(0);
      return null;
    },
  }),
});
