import { cliError, err, type HeadlessModule } from "@modular-cli/sdk";

export const falhar: HeadlessModule = {
  execute: () =>
    err(
      cliError.auth("DEMO_AUTH", "Demonstração: É preciso entrar para continuar.", {
        hint: "Isto é só uma demonstração; nada foi alterado.",
      }),
    ),
};
