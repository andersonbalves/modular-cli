import { createTestContext, runCommand } from "@modular-cli/sdk/testing";
import { nomeDaSaudacao, saudar } from "./efeitos-nas-portas";

// O núcleo puro testa-se sem mocks: dados entram, dados saem.
export const puro = nomeDaSaudacao("", "mundo") === "mundo";

// O handler testa-se com o contexto falso, que só grava o que o Addon fez.
export async function handler() {
  const contexto = createTestContext({ addonSettings: { nome: "Ana" } });
  const resultado = await runCommand({ loadHeadless: async () => saudar }, contexto);
  return { saida: resultado._unsafeUnwrap().data, logs: contexto.captures.logs.length };
}
