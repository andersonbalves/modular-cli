import { describe, expect, test } from "vitest";
import { HELP_TITLES, originLabel, usageErrorMessage } from "./ptbr-labels.js";

describe("REQ-CMD-03 PT-BR labels", () => {
  test("translates the help headings", () => {
    expect(HELP_TITLES["Usage:"]).toBe("Uso:");
  });

  test("omits the origin for built-in sources", () => {
    const source = { addonId: "a", trustTier: "community", origin: "registry" } as const;
    expect(originLabel(source)).toBe("a [community via registry]");
    expect(originLabel({ ...source, trustTier: "builtin" })).toBe("a [builtin]");
  });

  test.each([
    ["commander.unknownOption", "Opção desconhecida 'x'."],
    ["commander.unknownCommand", "Comando desconhecido 'x'."],
    ["commander.missingArgument", "Argumento obrigatório ausente 'x'."],
    ["commander.optionMissingArgument", "A opção 'x' requer um valor."],
    ["commander.missingMandatoryOptionValue", "A opção obrigatória 'x' não foi informada."],
    ["commander.excessArguments", "Argumentos em excesso."],
    ["commander.conflictingOption", "Opções em conflito."],
    ["commander.other", "bad 'x'"],
  ])("maps %s", (code, message) => {
    expect(usageErrorMessage(code, "error: bad 'x'")).toBe(message);
  });
});
