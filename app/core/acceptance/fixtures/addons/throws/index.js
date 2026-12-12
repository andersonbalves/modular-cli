import { err } from "@modular-cli/sdk";

const command = (name, execute) => ({
  path: ["throws", name],
  summary: `Quebra de um jeito: ${name}`,
  loadHeadless: async () => ({ execute }),
});

export default {
  id: "throws",
  name: "Throws",
  version: "1.0.0",
  apiVersion: 1,
  description: "Addon que quebra o contrato",
  commands: [
    command("lanca", () => {
      throw new Error("segredo interno /home/alguem/chave");
    }),
    command("rejeita", () => Promise.reject(new Error("falha assíncrona secreta"))),
    command("boom", () => err("boom")),
  ],
};
