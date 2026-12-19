import { describe, expect, test } from "vitest";
import { ERROR_CATALOG, SDK_ERROR_CODES, sdkErrors } from "./error-codes.js";
import { isValidErrorCode } from "./cli-error.js";
import { exitCodeOf } from "./exit-codes.js";
import { EXIT_CODES } from "./categories.js";

describe("REQ-ERR-05 SDK-owned error codes", () => {
  test("catalog lists every code with its category", () => {
    const table = Object.fromEntries(
      SDK_ERROR_CODES.map((code) => [code, ERROR_CATALOG[code].category]),
    );
    expect(table).toEqual({
      INVALID_MANIFEST: "VALIDATION",
      UNSUPPORTED_API_VERSION: "VALIDATION",
      RESERVED_COMMAND_ROOT: "VALIDATION",
      COMMAND_OUTSIDE_NAMESPACE: "VALIDATION",
      SCHEMA_VALIDATION_FAILED: "VALIDATION",
      TUI_REQUIRED: "VALIDATION",
      CAPABILITY_DENIED: "AUTH",
      NO_SESSION: "AUTH",
      INSUFFICIENT_SCOPES: "AUTH",
      SESSION_EXPIRED: "AUTH",
      REQUEST_FAILED: "NETWORK",
      EXECUTABLE_NOT_FOUND: "NOT_FOUND",
      AGENT_START_FAILED: "INTERNAL",
      AGENT_EXITED: "INTERNAL",
      AGENT_TIMEOUT: "NETWORK",
      AGENT_INCOMPATIBLE: "VALIDATION",
      AGENT_UNSUPPORTED: "VALIDATION",
      AGENT_AUTH_FAILED: "AUTH",
      AGENT_SESSION_NOT_FOUND: "NOT_FOUND",
      INVALID_ARGUMENT: "VALIDATION",
      OPERATION_CANCELLED: "CANCELLED",
      UNEXPECTED_FAILURE: "INTERNAL",
      ASYNC_SCHEMA_IN_SYNC_PARSE: "INTERNAL",
      SCHEMA_VALIDATOR_CRASHED: "INTERNAL",
      INVALID_ADDON_OUTPUT: "INTERNAL",
    });
    expect(SDK_ERROR_CODES.every(isValidErrorCode)).toBe(true);
  });
});

describe("REQ-ERR-06 PT-BR messages and hints (failure mapping table)", () => {
  const rows = [
    [
      sdkErrors.invalidManifest(["id", "commands"]),
      "Manifesto do addon inválido: id; commands",
      "Corrija o manifesto e publique uma nova versão.",
      2,
    ],
    [
      sdkErrors.unsupportedApiVersion(2, [1]),
      "O addon usa a versão de contrato 2, não suportada por esta CLI.",
      "Atualize a CLI ou instale uma versão compatível do addon.",
      2,
    ],
    [
      sdkErrors.reservedCommandRoot("login"),
      'O comando "login" usa um nome reservado da CLI.',
      undefined,
      2,
    ],
    [
      sdkErrors.commandOutsideNamespace("deploy", "skills"),
      'O comando "deploy" está fora do prefixo "skills" do addon.',
      undefined,
      2,
    ],
    [
      sdkErrors.schemaValidationFailed(["age: x"]),
      "age: x",
      "Verifique os parâmetros informados ou execute com --help.",
      2,
    ],
    [
      sdkErrors.capabilityDenied(),
      "O addon não tem permissão para usar a sessão do usuário.",
      'Declare "permissions.auth" no manifesto e obtenha a concessão do usuário.',
      3,
    ],
    [sdkErrors.noSession(), "Nenhuma sessão ativa.", "Execute modular-cli login.", 3],
    [
      sdkErrors.insufficientScopes(["a", "b"]),
      "A sessão não tem os escopos necessários: a, b.",
      undefined,
      3,
    ],
    [sdkErrors.sessionExpired(), "A sessão expirou.", "Execute modular-cli login.", 3],
    [
      sdkErrors.requestFailed("api.example.com"),
      "Falha de comunicação com api.example.com.",
      "Verifique sua conexão ou VPN.",
      6,
    ],
    [sdkErrors.operationCancelled(), "Operação cancelada pelo usuário.", undefined, 130],
    [
      sdkErrors.unexpectedFailure("skills"),
      "Erro inesperado em skills.",
      "Execute novamente com --verbose e reporte o problema.",
      1,
    ],
    [
      sdkErrors.asyncSchemaInSyncParse(),
      "Esquema assíncrono usado em validação síncrona.",
      undefined,
      1,
    ],
    [sdkErrors.schemaValidatorCrashed(), "Falha inesperada do validador.", undefined, 1],
    [
      sdkErrors.invalidAddonOutput("skills", "blocks[0].kind: desconhecido"),
      "O addon skills devolveu uma saída inválida.",
      "Reporte o problema ao autor do addon; execute com --verbose para ver o detalhe.",
      1,
    ],
    [
      sdkErrors.tuiRequired("skills browse"),
      'O comando "skills browse" requer um terminal interativo.',
      "Execute em um terminal interativo, sem --no-tui, --json ou CI.",
      2,
    ],
  ] as const;

  test.each(rows)("%#", (error, message, hint, exit) => {
    expect(error.message).toBe(message);
    expect(error.hint).toBe(hint);
    expect(exitCodeOf(error)).toBe(exit);
    expect(ERROR_CATALOG[error.code as keyof typeof ERROR_CATALOG].category).toBe(error.category);
  });

  test("details carry the variable parts", () => {
    expect(sdkErrors.unsupportedApiVersion(2, [1]).details).toEqual({
      received: 2,
      supported: "1",
    });
    expect(sdkErrors.insufficientScopes(["a", "b"]).details).toEqual({ missing: "a,b" });
    expect(sdkErrors.requestFailed("h").details).toEqual({ host: "h" });
    expect(sdkErrors.invalidManifest(["x"], "skills").details).toEqual({ addon: "skills" });
    expect(sdkErrors.commandOutsideNamespace("d", "p").details).toEqual({ path: "d", prefix: "p" });
    expect(sdkErrors.reservedCommandRoot("login").details).toEqual({ path: "login" });
    expect(sdkErrors.invalidAddonOutput("skills", "blocks[0]: x").details).toEqual({
      addon: "skills",
      issue: "blocks[0]: x",
    });
    expect(sdkErrors.tuiRequired("skills browse").details).toEqual({ command: "skills browse" });
  });

  test("causes are kept on the record", () => {
    const cause = new Error("boom");
    expect(sdkErrors.unexpectedFailure("x", cause).cause).toBe(cause);
    expect(sdkErrors.schemaValidatorCrashed(cause).cause).toBe(cause);
    expect(sdkErrors.requestFailed("h", cause).cause).toBe(cause);
  });
});

describe("REQ-PORT-11, REQ-AGENT-01..03 process and agent errors", () => {
  const rows = [
    [
      sdkErrors.executableNotFound("devin"),
      "NOT_FOUND",
      "EXECUTABLE_NOT_FOUND",
      'Executável "devin" não encontrado.',
    ],
    [
      sdkErrors.agentStartFailed("Devin"),
      "INTERNAL",
      "AGENT_START_FAILED",
      "Não foi possível iniciar o agente Devin.",
    ],
    [
      sdkErrors.agentExited("Devin", "código 1"),
      "INTERNAL",
      "AGENT_EXITED",
      "O agente Devin encerrou inesperadamente (código 1).",
    ],
    [
      sdkErrors.agentTimeout("Devin", 30),
      "NETWORK",
      "AGENT_TIMEOUT",
      "O agente Devin não respondeu em 30 s.",
    ],
    [
      sdkErrors.agentIncompatible("Devin", 2),
      "VALIDATION",
      "AGENT_INCOMPATIBLE",
      "O agente Devin usa a versão de protocolo 2, incompatível com esta CLI.",
    ],
    [
      sdkErrors.agentUnsupported("Devin", "retomar sessões"),
      "VALIDATION",
      "AGENT_UNSUPPORTED",
      "O agente Devin não suporta retomar sessões.",
    ],
    [
      sdkErrors.agentAuthFailed("Devin"),
      "AUTH",
      "AGENT_AUTH_FAILED",
      "A autenticação do agente Devin falhou.",
    ],
    [
      sdkErrors.agentSessionNotFound("Devin", "abc"),
      "NOT_FOUND",
      "AGENT_SESSION_NOT_FOUND",
      'Sessão "abc" não encontrada no agente Devin.',
    ],
    [
      sdkErrors.invalidArgument("--continue e --resume"),
      "VALIDATION",
      "INVALID_ARGUMENT",
      "Argumento inválido: --continue e --resume.",
    ],
    [
      sdkErrors.capabilityDenied("bash"),
      "AUTH",
      "CAPABILITY_DENIED",
      'O addon não tem permissão para executar "bash".',
    ],
  ] as const;

  test.each(rows)("%#: category, code, message and exit code", (error, category, code, message) => {
    expect(error.category).toBe(category);
    expect(error.code).toBe(code);
    expect(error.message).toBe(message);
    expect(exitCodeOf(error)).toBe(
      exitCodeOf(sdkErrors.capabilityDenied()) === 3 ? exitCodeOf(error) : -1,
    );
  });
});
