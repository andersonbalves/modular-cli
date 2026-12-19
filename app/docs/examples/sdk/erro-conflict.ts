import { cliError, err, type HeadlessModule } from "@modular-cli/sdk";

export const falhar: HeadlessModule = {
  execute: () =>
    err(
      cliError.conflict("DEMO_CONFLICT", "Demonstração: O recurso já existe em outro estado.", {
        hint: "Isto é só uma demonstração; nada foi alterado.",
      }),
    ),
};
