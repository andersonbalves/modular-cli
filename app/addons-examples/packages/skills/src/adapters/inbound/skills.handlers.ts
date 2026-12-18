import { cliError, err, ok, type HeadlessModule } from "@modular-cli/sdk";
import { BUILTIN_SKILLS, findSkill } from "../../domain/skills.js";

export const listSkillHandler: HeadlessModule = {
  execute() {
    return ok({
      data: BUILTIN_SKILLS.map((s) => ({
        id: s.id,
        summary: s.summary,
        installed: s.installed,
      })),
      blocks: [
        {
          kind: "table",
          columns: [
            { key: "id", header: "Skill" },
            { key: "summary", header: "Resumo" },
            { key: "installed", header: "Instalada" },
          ],
          rows: BUILTIN_SKILLS.map((s) => ({
            id: s.id,
            summary: s.summary,
            installed: s.installed ? "sim" : "não",
          })),
        },
      ],
    });
  },
};

export const installSkillHandler: HeadlessModule = {
  execute(input) {
    const name = typeof input.args["name"] === "string" ? input.args["name"] : undefined;
    if (!name) {
      return err(cliError.validation("INVALID_SKILL_NAME", "Informe o nome da skill."));
    }
    const found = findSkill(name);
    if (!found) {
      return err(
        cliError.notFound("SKILL_NOT_FOUND", `Skill desconhecida: ${name}.`, {
          hint: `Disponíveis: ${BUILTIN_SKILLS.map((s) => s.id).join(", ")}.`,
        }),
      );
    }
    return ok({
      data: { id: found.id, installed: true },
      blocks: [{ kind: "status", level: "success", text: `Skill ${found.id} instalada.` }],
    });
  },
};
