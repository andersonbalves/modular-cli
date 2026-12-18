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
            blocks: [{ kind: "text", text: `Olá, ${input.args.nome ?? "mundo"}!` }],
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
            blocks: [
              {
                kind: "table",
                columns: [
                  { key: "id", header: "ID" },
                  { key: "nome", header: "Nome" },
                ],
                rows: [
                  { id: 1, nome: "alfa" },
                  { id: 2, nome: "beta" },
                ],
              },
            ],
          }),
      }),
    },
    {
      path: ["valid", "blocos"],
      summary: "Devolve um bloco de cada tipo útil",
      loadHeadless: async () => ({
        execute: () =>
          ok({
            data: { blocos: true },
            blocks: [
              { kind: "status", level: "error", text: "algo falhou" },
              { kind: "text", text: "\u001b[2J\u001b]0;titulo\u0007texto limpo" },
              { kind: "keyValue", entries: [{ key: "chave", value: "valor" }] },
            ],
          }),
      }),
    },
    {
      path: ["valid", "invalido"],
      summary: "Devolve um bloco fora do vocabulário",
      loadHeadless: async () => ({
        execute: () => ok({ data: { n: 1 }, blocks: [{ kind: "banner", text: "x" }] }),
      }),
    },
    {
      path: ["valid", "progresso"],
      summary: "Reporta o andamento pelo ui",
      loadHeadless: async () => ({
        execute: (_input, context) => {
          const progress = context.ui.progress({ total: 10, label: "processando" });
          for (let step = 0; step < 10; step += 1) progress.advance();
          progress.done();
          return ok({
            data: { passos: 10 },
            blocks: [{ kind: "status", level: "success", text: "concluído" }],
          });
        },
      }),
    },
    {
      path: ["valid", "painel"],
      summary: "Só abre em terminal interativo",
      loadTui: async () => ({ View: () => null }),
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
          return ok({
            data: "sucesso tardio",
            blocks: [{ kind: "text", text: "SUCESSO TARDIO" }],
          });
        },
      }),
    },
  ],
};
