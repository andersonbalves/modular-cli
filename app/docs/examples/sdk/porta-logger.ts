import { ok, type HeadlessModule } from "@modular-cli/sdk";

export const registrar: HeadlessModule = {
  execute(_input, { logger }) {
    logger.debug("lendo o catálogo", { origem: "cache" });
    logger.warn("o cache está velho", { idadeEmHoras: 30 });
    return logger.critical("catálogo inconsistente", { itens: 0 }).map(() => ({ data: null }));
  },
};

export const silencioso: HeadlessModule = { execute: () => ok({ data: null }) };
