import { type HeadlessModule } from "@modular-cli/sdk";

export const medir: HeadlessModule = {
  execute(_input, { telemetry }) {
    telemetry.track("skills.listar", { filtrado: false });
    return telemetry
      .span(
        "skills.baixar",
        (span) => {
          span.setAttribute("itens", 3);
          span.addEvent("cache.miss", { chave: "catalogo" });
          return telemetry.trackImmediate("skills.baixadas", { itens: 3 });
        },
        { origem: "rede" },
      )
      .map(() => ({ data: { itens: 3 } }));
  },
};
