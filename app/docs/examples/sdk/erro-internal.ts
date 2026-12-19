import { cliError, err, type HeadlessModule } from "@modular-cli/sdk";

export const falhar: HeadlessModule = {
  execute: () =>
    err(
      cliError.internal("DEMO_INTERNAL", "Demonstração: Algo inesperado aconteceu.", {
        hint: "Isto é só uma demonstração; nada foi alterado.",
      }),
    ),
};
