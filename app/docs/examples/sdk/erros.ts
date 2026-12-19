import { cliError, err, exitCodeOf, isCliError, ok, type HeadlessModule } from "@modular-cli/sdk";

export const mostrar: HeadlessModule = {
  execute(input) {
    const nome = String(input.args["nome"] ?? "");
    if (nome === "") {
      return err(
        cliError.validation("NOME_OBRIGATORIO", "Informe o nome da skill.", {
          hint: "Execute modular-cli skills show <nome>.",
        }),
      );
    }
    if (nome === "fantasma") {
      return err(
        cliError.notFound("SKILL_NOT_FOUND", `Skill desconhecida: ${nome}.`, {
          details: { nome },
        }),
      );
    }
    return ok({ data: { nome } });
  },
};

// Um CliError é um dado: o código de saída sai da categoria.
const falha = cliError.conflict("SKILL_JA_INSTALADA", "A skill já está instalada.");
export const codigo: number = isCliError(falha) ? exitCodeOf(falha) : 0;
