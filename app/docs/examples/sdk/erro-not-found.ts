import { cliError, err, type HeadlessModule } from "@modular-cli/sdk";

export const falhar: HeadlessModule = {
  execute: () =>
    err(
      cliError.notFound("DEMO_NOT_FOUND", "Demonstração: O recurso pedido não existe.", {
        hint: "Isto é só uma demonstração; nada foi alterado.",
      }),
    ),
};
