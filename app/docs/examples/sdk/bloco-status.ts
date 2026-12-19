import { ok, type HeadlessModule } from "@modular-cli/sdk";

export const exemplo: HeadlessModule = {
  execute: () =>
    ok({
      data: {},
      blocks: [
        { kind: "status", level: "success", text: "Operação concluída." },
        { kind: "status", level: "error", text: "Não foi possível concluir." },
        { kind: "status", level: "warning", text: "Atenção: há itens pendentes." },
        { kind: "status", level: "info", text: "Nada a fazer por enquanto." },
      ],
    }),
};
