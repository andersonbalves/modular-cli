import { ok, type HeadlessModule } from "@modular-cli/sdk";

export const exemplo: HeadlessModule = {
  execute: () =>
    ok({
      data: {},
      blocks: [
        { kind: "list", items: ["maçã", "banana", "caju"] },
        { kind: "list", items: ["instalar", "configurar", "executar"], ordered: true },
      ],
    }),
};
