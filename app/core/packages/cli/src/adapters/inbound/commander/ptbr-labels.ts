import type { CommandSource } from "@modular-cli/engine";

/** Commander's built-in help headings, translated (REQ-CMD-03). */
export const HELP_TITLES: Readonly<Record<string, string>> = {
  "Usage:": "Uso:",
  "Options:": "Opções:",
  "Commands:": "Comandos:",
  "Arguments:": "Argumentos:",
  "Global Options:": "Opções globais:",
};

export const HELP_OPTION_DESCRIPTION = "Mostra a ajuda";
export const VERSION_OPTION_DESCRIPTION = "Mostra a versão da CLI";
export const HELP_COMMAND_DESCRIPTION = "Mostra a ajuda de um comando";

export const GLOBAL_OPTION_DESCRIPTIONS = {
  json: "Escreve o resultado como JSON em stdout",
  noTui: "Nunca abre a interface interativa",
  simulateTui: "Abre a interface interativa mesmo sem terminal (testes)",
  theme: "Tema da interface",
  verbose: "Escreve registros detalhados em stderr",
  debugTelemetry: "Escreve em stderr os registros de telemetria já sanitizados",
} as const;

/** `<addon id> [<trust tier> via <origin>]`, omitting the origin for built-in sources. */
export const originLabel = (
  source: Pick<CommandSource, "addonId" | "trustTier" | "origin">,
): string =>
  source.trustTier === "builtin" || source.origin === undefined
    ? `${source.addonId} [${source.trustTier}]`
    : `${source.addonId} [${source.trustTier} via ${source.origin}]`;

const quoted = (message: string): string | undefined => /'([^']+)'/.exec(message)?.[1];

/** Commander's English error messages as PT-BR usage errors, keyed by Commander's error code. */
export const usageErrorMessage = (code: string, english: string): string => {
  const subject = quoted(english);
  switch (code) {
    case "commander.unknownOption":
      return `Opção desconhecida '${subject ?? ""}'.`;
    case "commander.unknownCommand":
      return `Comando desconhecido '${subject ?? ""}'.`;
    case "commander.missingArgument":
      return `Argumento obrigatório ausente '${subject ?? ""}'.`;
    case "commander.optionMissingArgument":
      return `A opção '${subject ?? ""}' requer um valor.`;
    case "commander.missingMandatoryOptionValue":
      return `A opção obrigatória '${subject ?? ""}' não foi informada.`;
    case "commander.excessArguments":
      return "Argumentos em excesso.";
    case "commander.invalidArgument":
      return english.replace(/^error: /, "").replace("is invalid", "é inválido");
    case "commander.conflictingOption":
      return "Opções em conflito.";
    default:
      return english.replace(/^error: /, "");
  }
};
