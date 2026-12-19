import { ok, type HeadlessModule } from "@modular-cli/sdk";

export const exemplo: HeadlessModule = {
  execute: () =>
    ok({
      data: {},
      blocks: [
        {
          kind: "table",
          columns: [
            { key: "name", header: "Nome" },
            { key: "role", header: "Papel" },
            { key: "active", header: "Ativo" },
          ],
          rows: [
            { name: "Ana", role: "Autora", active: true },
            { name: "Bruno", role: "Revisor", active: true },
            { name: "Carla", role: "Mantenedora", active: false },
          ],
        },
      ],
    }),
};
