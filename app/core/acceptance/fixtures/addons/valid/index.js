import { cliError, err, ok } from "@modular-cli/sdk";

export default {
  id: "valid",
  name: "Valid",
  version: "1.0.0",
  apiVersion: 1,
  description: "Addon válido de fixture",
  commands: [
    {
      path: ["valid", "hello"],
      summary: "Diz olá",
      args: [{ name: "nome", description: "Quem cumprimentar" }],
      options: [{ name: "alto", type: "boolean", description: "Em voz alta" }],
      loadHeadless: async () => ({
        execute: (input) =>
          ok({
            data: { nome: input.args.nome ?? "mundo", alto: input.options.alto === true },
            message: `Olá, ${input.args.nome ?? "mundo"}!`,
          }),
      }),
    },
    {
      path: ["valid", "tabela"],
      summary: "Lista itens em tabela",
      loadHeadless: async () => ({
        execute: () =>
          ok({
            data: [{ id: 1, nome: "alfa" }],
            table: {
              columns: [
                { key: "id", header: "ID" },
                { key: "nome", header: "Nome" },
              ],
              rows: [
                { id: 1, nome: "alfa" },
                { id: 2, nome: "beta" },
              ],
            },
          }),
      }),
    },
    {
      path: ["valid", "falha"],
      summary: "Falha com NOT_FOUND",
      loadHeadless: async () => ({
        execute: () =>
          err(
            cliError.notFound("SKILL_NOT_FOUND", "Skill não encontrada.", {
              hint: "Use valid hello.",
            }),
          ),
      }),
    },
    {
      path: ["valid", "espera"],
      summary: "Espera o sinal de cancelamento",
      loadHeadless: async () => ({
        execute: async (_input, context) => {
          context.logger.info("pronto");
          await new Promise((resolve) => {
            const timer = setTimeout(resolve, 20000);
            context.signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), {
              once: true,
            });
          });
          return ok({ data: "sucesso tardio", message: "SUCESSO TARDIO" });
        },
      }),
    },
  ],
};
