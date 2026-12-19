import type { CliErrorCategory } from "./categories.js";
import { cliError, type CliError, type ErrorCode } from "./cli-error.js";

export interface ErrorCatalogEntry {
  /** The category the code belongs to; it decides the exit code. */
  readonly category: CliErrorCategory;
  /** PT-BR template; `<name>` placeholders are filled by the builders below. */
  readonly message: string;
  /** PT-BR hint, when the failure has a standard remedy. */
  readonly hint?: string;
}

/**
 * SDK-owned error codes (REQ-ERR-05). The `code` is the contract; message and hint text may change
 * in any release and must never be matched by consumers (REQ-ERR-06, D8).
 */
export const ERROR_CATALOG = {
  INVALID_MANIFEST: {
    category: "VALIDATION",
    message: "Manifesto do addon inválido: <issues>",
    hint: "Corrija o manifesto e publique uma nova versão.",
  },
  UNSUPPORTED_API_VERSION: {
    category: "VALIDATION",
    message: "O addon usa a versão de contrato <received>, não suportada por esta CLI.",
    hint: "Atualize a CLI ou instale uma versão compatível do addon.",
  },
  RESERVED_COMMAND_ROOT: {
    category: "VALIDATION",
    message: 'O comando "<path>" usa um nome reservado da CLI.',
  },
  COMMAND_OUTSIDE_NAMESPACE: {
    category: "VALIDATION",
    message: 'O comando "<path>" está fora do prefixo "<prefix>" do addon.',
  },
  SCHEMA_VALIDATION_FAILED: {
    category: "VALIDATION",
    message: "<issues>",
    hint: "Verifique os parâmetros informados ou execute com --help.",
  },
  TUI_REQUIRED: {
    category: "VALIDATION",
    message: 'O comando "<command>" requer um terminal interativo.',
    hint: "Execute em um terminal interativo, sem --no-tui, --json ou CI.",
  },
  CAPABILITY_DENIED: {
    category: "AUTH",
    message: "O addon não tem permissão para usar a sessão do usuário.",
    hint: 'Declare "permissions.auth" no manifesto e obtenha a concessão do usuário.',
  },
  NO_SESSION: {
    category: "AUTH",
    message: "Nenhuma sessão ativa.",
    hint: "Execute modular-cli login.",
  },
  INSUFFICIENT_SCOPES: {
    category: "AUTH",
    message: "A sessão não tem os escopos necessários: <scopes>.",
  },
  SESSION_EXPIRED: {
    category: "AUTH",
    message: "A sessão expirou.",
    hint: "Execute modular-cli login.",
  },
  REQUEST_FAILED: {
    category: "NETWORK",
    message: "Falha de comunicação com <host>.",
    hint: "Verifique sua conexão ou VPN.",
  },
  OPERATION_CANCELLED: {
    category: "CANCELLED",
    message: "Operação cancelada pelo usuário.",
  },
  UNEXPECTED_FAILURE: {
    category: "INTERNAL",
    message: "Erro inesperado em <source>.",
    hint: "Execute novamente com --verbose e reporte o problema.",
  },
  ASYNC_SCHEMA_IN_SYNC_PARSE: {
    category: "INTERNAL",
    message: "Esquema assíncrono usado em validação síncrona.",
  },
  SCHEMA_VALIDATOR_CRASHED: {
    category: "INTERNAL",
    message: "Falha inesperada do validador.",
  },
  INVALID_ADDON_OUTPUT: {
    category: "INTERNAL",
    message: "O addon <addon> devolveu uma saída inválida.",
    hint: "Reporte o problema ao autor do addon; execute com --verbose para ver o detalhe.",
  },
} as const satisfies Record<string, ErrorCatalogEntry>;

export type SdkErrorCode = keyof typeof ERROR_CATALOG;

export const SDK_ERROR_CODES = Object.keys(ERROR_CATALOG) as readonly SdkErrorCode[];

const fill = (template: string, values: Readonly<Record<string, string>>): string =>
  template.replace(/<(\w+)>/g, (placeholder, name: string) => values[name] ?? placeholder);

const FACTORY = {
  VALIDATION: cliError.validation,
  AUTH: cliError.auth,
  NETWORK: cliError.network,
  CANCELLED: (code: ErrorCode, message: string, options?: Parameters<typeof cliError.auth>[2]) =>
    cliError.cancelled(message, options, code),
  INTERNAL: cliError.internal,
  NOT_FOUND: cliError.notFound,
  CONFLICT: cliError.conflict,
} as const;

type Extra = {
  readonly details?: Record<string, string | number | boolean>;
  readonly cause?: unknown;
};

const build = (
  code: SdkErrorCode,
  values: Readonly<Record<string, string>>,
  extra: Extra = {},
): CliError => {
  const entry: ErrorCatalogEntry = ERROR_CATALOG[code];
  return FACTORY[entry.category](code, fill(entry.message, values), {
    ...(entry.hint === undefined ? {} : { hint: entry.hint }),
    ...(extra.details === undefined ? {} : { details: extra.details }),
    ...("cause" in extra ? { cause: extra.cause } : {}),
  });
};

/** One builder per SDK-owned code, so message, hint, category and `details` stay in one place. */
export const sdkErrors = {
  invalidManifest: (issues: readonly string[], addon?: string): CliError =>
    build(
      "INVALID_MANIFEST",
      { issues: issues.join("; ") },
      addon === undefined ? {} : { details: { addon } },
    ),
  unsupportedApiVersion: (received: number | string, supported: readonly number[]): CliError =>
    build(
      "UNSUPPORTED_API_VERSION",
      { received: String(received) },
      {
        details: {
          received: typeof received === "number" ? received : String(received),
          supported: supported.join(","),
        },
      },
    ),
  reservedCommandRoot: (path: string): CliError =>
    build("RESERVED_COMMAND_ROOT", { path }, { details: { path } }),
  commandOutsideNamespace: (path: string, prefix: string): CliError =>
    build("COMMAND_OUTSIDE_NAMESPACE", { path, prefix }, { details: { path, prefix } }),
  schemaValidationFailed: (issues: readonly string[]): CliError =>
    build("SCHEMA_VALIDATION_FAILED", { issues: issues.join("; ") }),
  tuiRequired: (command: string): CliError =>
    build("TUI_REQUIRED", { command }, { details: { command } }),
  capabilityDenied: (): CliError => build("CAPABILITY_DENIED", {}),
  noSession: (): CliError => build("NO_SESSION", {}),
  insufficientScopes: (missing: readonly string[]): CliError =>
    build(
      "INSUFFICIENT_SCOPES",
      { scopes: missing.join(", ") },
      { details: { missing: missing.join(",") } },
    ),
  sessionExpired: (): CliError => build("SESSION_EXPIRED", {}),
  requestFailed: (host: string, cause?: unknown): CliError =>
    build(
      "REQUEST_FAILED",
      { host },
      { details: { host }, ...(cause === undefined ? {} : { cause }) },
    ),
  operationCancelled: (): CliError => build("OPERATION_CANCELLED", {}),
  unexpectedFailure: (source: string, cause?: unknown): CliError =>
    build("UNEXPECTED_FAILURE", { source }, cause === undefined ? {} : { cause }),
  invalidAddonOutput: (addon: string, issue: string): CliError =>
    build("INVALID_ADDON_OUTPUT", { addon }, { details: { addon, issue } }),
  asyncSchemaInSyncParse: (): CliError => build("ASYNC_SCHEMA_IN_SYNC_PARSE", {}),
  schemaValidatorCrashed: (cause?: unknown): CliError =>
    build("SCHEMA_VALIDATOR_CRASHED", {}, cause === undefined ? {} : { cause }),
} as const;
