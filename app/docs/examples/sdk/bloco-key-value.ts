import { ok, type HeadlessModule } from "@modular-cli/sdk";

export const exemplo: HeadlessModule = {
  execute: () =>
    ok({
      data: {},
      blocks: [
        {
          kind: "keyValue",
          entries: [
            { key: "Nome", value: "showcase" },
            { key: "Versão", value: "0.1.0" },
            { key: "Licença", value: "MIT" },
          ],
        },
      ],
    }),
};
