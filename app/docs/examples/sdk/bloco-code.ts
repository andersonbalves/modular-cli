import { ok, type HeadlessModule } from "@modular-cli/sdk";

export const exemplo: HeadlessModule = {
  execute: () =>
    ok({
      data: {},
      blocks: [
        {
          kind: "code",
          language: "ts",
          text: "const saudacao = (nome: string) => `Olá, ${nome}!`;",
        },
      ],
    }),
};
