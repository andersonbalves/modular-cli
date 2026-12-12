import { cliError, type CliError } from "@modular-cli/sdk";

/** Error codes owned by the host (the SDK owns the contract-level ones). */
export const engineErrors = {
  invalidPolicy: (issues: readonly string[]): CliError =>
    cliError.internal("INVALID_POLICY", "A política da CLI é inválida.", {
      hint: "Reinstale ou atualize a CLI.",
      details: { issues: issues.join("; ") },
    }),
  cliHomeUnavailable: (path: string, cause?: unknown): CliError =>
    cliError.internal(
      "CLI_HOME_UNAVAILABLE",
      `Não foi possível usar o diretório da CLI em ${path}.`,
      {
        hint: "Verifique permissões ou defina MODULAR_CLI_HOME.",
        details: { path },
        cause,
      },
    ),
  addonLoadFailed: (packageName: string, cause?: unknown): CliError =>
    cliError.internal("ADDON_LOAD_FAILED", `Não foi possível carregar o addon ${packageName}.`, {
      hint: "Reinstale o addon.",
      details: { package: packageName },
      cause,
    }),
  invalidAddonSettings: (addon: string, issues: readonly string[]): CliError =>
    cliError.validation(
      "INVALID_ADDON_SETTINGS",
      `Configuração inválida para ${addon}: ${issues.join("; ")}`,
      { hint: "Corrija com modular-cli config.", details: { addon } },
    ),
  invalidUsage: (message: string): CliError =>
    cliError.validation("INVALID_USAGE", message, { hint: "Execute com --help." }),
  notImplemented: (): CliError =>
    cliError.internal("NOT_IMPLEMENTED", "Operação ainda não disponível."),
  hostFailure: (cause?: unknown): CliError =>
    cliError.internal("UNEXPECTED_FAILURE", "Erro inesperado na CLI.", {
      hint: "Execute novamente com --verbose e reporte o problema.",
      cause,
    }),
} as const;
