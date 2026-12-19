import { cliError, err, type HeadlessModule } from "@modular-cli/sdk";

export const falhar: HeadlessModule = {
  execute: () =>
    err(
      cliError.validation("DEMO_VALIDATION", "Demonstração: Um valor informado não é válido.", {
        hint: "Isto é só uma demonstração; nada foi alterado.",
      }),
    ),
};
