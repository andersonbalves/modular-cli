import { ok, type HeadlessModule } from "@modular-cli/sdk";
import { createTestContext, renderBlocks, runCommand } from "@modular-cli/sdk/testing";

const comando = {
  path: ["skills", "list"],
  loadHeadless: async (): Promise<HeadlessModule> => ({
    execute: (_input, { logger }) => {
      logger.info("listado");
      return ok({
        data: [],
        blocks: [{ kind: "status", level: "success", text: "Nenhuma skill." }],
      });
    },
  }),
};

export async function testar() {
  const contexto = createTestContext({ addonId: "skills", session: null });
  const resultado = await runCommand(comando, contexto);
  const saida = resultado._unsafeUnwrap();
  return {
    texto: renderBlocks(saida.blocks ?? [], { width: 60 }),
    logs: contexto.captures.logs.map((registro) => registro.message),
  };
}
