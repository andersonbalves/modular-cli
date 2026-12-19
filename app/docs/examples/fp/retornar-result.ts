import { cliError, err, ok, type HeadlessModule } from "@modular-cli/sdk";

export const mostrar: HeadlessModule = {
  execute(input) {
    const nome = input.args["nome"];
    if (typeof nome !== "string") {
      return err(cliError.validation("NOME_OBRIGATORIO", "Informe o nome da skill."));
    }
    return ok({ data: { nome } });
  },
};
