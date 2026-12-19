import { cliError, err, type HeadlessModule } from "@modular-cli/sdk";

export const falhar: HeadlessModule = {
  execute: () =>
    err(
      cliError.network("DEMO_NETWORK", "Demonstração: Não foi possível alcançar o servidor.", {
        hint: "Isto é só uma demonstração; nada foi alterado.",
      }),
    ),
};
