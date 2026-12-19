import { ok, type HeadlessModule } from "@modular-cli/sdk";

export const exemplo: HeadlessModule = {
  execute: () =>
    ok({
      data: {},
      blocks: [
        {
          kind: "section",
          title: "Seção de exemplo",
          blocks: [
            { kind: "text", text: "Uma seção agrupa blocos sob um título." },
            { kind: "list", items: ["primeiro", "segundo"] },
          ],
        },
      ],
    }),
};
