import { cliError, err, ok, type HeadlessModule } from "@modular-cli/sdk";

export const listar: HeadlessModule = {
  execute(input, context) {
    const filtro = input.options["filtro"];
    context.logger.info("listando skills", { filtro: String(filtro ?? "") });
    if (filtro === "?") {
      return err(cliError.validation("FILTRO_INVALIDO", "O filtro '?' não é aceito."));
    }
    const skills = [{ id: "lint", instalada: true }];
    return ok({
      data: skills,
      blocks: [
        { kind: "status", level: "success", text: `${skills.length} skill encontrada.` },
        {
          kind: "table",
          columns: [{ key: "id", header: "Skill" }],
          rows: skills.map(({ id }) => ({ id })),
        },
      ],
    });
  },
};
