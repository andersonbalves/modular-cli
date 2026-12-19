import { ResultAsync, type CliError, type HeadlessModule } from "@modular-cli/sdk";

declare const baixar: (indice: number) => ResultAsync<number, CliError>;

export const sincronizar: HeadlessModule = {
  execute(_input, { ui }) {
    const espera = ui.spinner("Consultando o catálogo…");
    const barra = ui.progress({ total: 3, label: "Baixando" });
    return baixar(0)
      .andThen(() => baixar(1))
      .andThen(() => baixar(2))
      .map((ultimo) => {
        barra.advance(3);
        barra.done();
        espera.succeed("Catálogo atualizado");
        return { data: { baixadas: ultimo + 1 } };
      })
      .mapErr((erro) => {
        barra.fail();
        espera.fail();
        return erro;
      });
  },
};
