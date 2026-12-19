import { ok, type HeadlessModule } from "@modular-cli/sdk";

// Núcleo puro: recebe dados e devolve dados.
export const nomeDaSaudacao = (nome: string | undefined, padrao: string): string =>
  nome === undefined || nome === "" ? padrao : nome;

// Casca fina: lê da porta, chama o núcleo e devolve.
export const saudar: HeadlessModule = {
  execute(input, { config, logger }) {
    const padrao = config.getAddonSettings<{ readonly nome?: string }>().nome ?? "mundo";
    const nome = nomeDaSaudacao(String(input.args["nome"] ?? ""), padrao);
    logger.info("saudação", { nome });
    return ok({ data: { saudacao: `Olá, ${nome}!` } });
  },
};
