import { decode, decodeSync, ok, type HeadlessModule } from "@modular-cli/sdk";
import { z } from "zod";

const Filtro = z.strictObject({ nome: z.string().min(1), limite: z.number().int().positive() });

export const buscar: HeadlessModule = {
  execute: (input) =>
    decode(Filtro, { nome: input.args["nome"], limite: input.options["limite"] }).map((filtro) => ({
      data: { nome: filtro.nome, limite: filtro.limite },
    })),
};

// Para esquemas síncronos, sem promessa:
export const validado = decodeSync(Filtro, { nome: "lint", limite: 5 }).andThen((filtro) =>
  ok(filtro.limite),
);
