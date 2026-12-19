import { err, ok, type Result } from "neverthrow";
import type { CliError } from "../errors/cli-error.js";
import { sdkErrors } from "../errors/error-codes.js";
import { SUPPORTED_API_VERSIONS, API_VERSION, isSupportedApiVersion } from "./api-version.js";
import { checkCommand, checkDuplicatePaths, type CommandDefinition } from "./command-definition.js";
import { isNonEmptyString, isRecord, issue, type Issue } from "./issue.js";
import type { AddonManifest, ConfigField } from "./manifest.js";
import { checkNamespace, isReservedRoot, type NamespaceViolation } from "./namespace.js";
import { isValidSegment } from "./command-definition.js";
import {
  isValidEnvName,
  isValidExecutableName,
  type PermissionDeclaration,
} from "./permissions.js";

const ID_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
export const ADDON_ID_MAX_LENGTH = 40;

/** REQ-ADDON-02: kebab-case, starting with a letter, at most 40 characters. */
export const isValidAddonId = (value: unknown): value is string =>
  typeof value === "string" && value.length <= ADDON_ID_MAX_LENGTH && ID_PATTERN.test(value);

const checkPermissions = (value: unknown): { value?: PermissionDeclaration; issues: Issue[] } => {
  if (!isRecord(value)) return { issues: [issue("permissions: deve ser um objeto")] };
  const issues: Issue[] = [];
  if (value["auth"] !== undefined && typeof value["auth"] !== "boolean") {
    issues.push(issue("permissions.auth: deve ser booleano"));
  }
  const env = value["env"];
  if (
    env !== undefined &&
    !(Array.isArray(env) && env.every((name: unknown) => isValidEnvName(name)))
  ) {
    issues.push(
      issue(
        "permissions.env: deve ser uma lista de nomes de variáveis em MAIÚSCULAS (A-Z, 0-9 e _)",
      ),
    );
  }
  const spawn = value["spawn"];
  if (spawn !== undefined && !Array.isArray(spawn)) {
    issues.push(issue("permissions.spawn: deve ser uma lista de nomes de executáveis"));
  } else if (Array.isArray(spawn)) {
    for (const entry of spawn) {
      if (!isValidExecutableName(entry)) {
        issues.push(
          issue(
            `permissions.spawn: nome de executável inválido (${entry === "" ? "vazio" : JSON.stringify(entry).slice(1, -1)}); use só o nome do arquivo, sem caminho nem curinga`,
          ),
        );
      }
    }
  }
  if (issues.length > 0) return { issues };
  return {
    issues,
    value: {
      ...(Array.isArray(spawn) ? { spawn: [...(spawn as string[])] } : {}),
      ...(typeof value["auth"] === "boolean" ? { auth: value["auth"] } : {}),
      ...(Array.isArray(env) ? { env: [...(env as string[])] } : {}),
    },
  };
};

const checkConfigFields = (value: unknown): { value?: ConfigField[]; issues: Issue[] } => {
  if (!Array.isArray(value)) return { issues: [issue("configFields: deve ser uma lista")] };
  const issues: Issue[] = [];
  const fields: ConfigField[] = [];
  value.forEach((raw: unknown, index) => {
    const at = `configFields[${index}]`;
    if (!isRecord(raw)) {
      issues.push(issue(`${at}: deve ser um objeto`));
      return;
    }
    const before = issues.length;
    if (!isNonEmptyString(raw["key"])) issues.push(issue(`${at}.key: deve ser um texto não vazio`));
    if (typeof raw["description"] !== "string")
      issues.push(issue(`${at}.description: deve ser texto`));
    if (!["string", "number", "boolean"].includes(raw["type"] as string)) {
      issues.push(issue(`${at}.type: deve ser "string", "number" ou "boolean"`));
    }
    if (raw["required"] !== undefined && typeof raw["required"] !== "boolean") {
      issues.push(issue(`${at}.required: deve ser booleano`));
    }
    if (raw["secret"] !== undefined && typeof raw["secret"] !== "boolean") {
      issues.push(issue(`${at}.secret: deve ser booleano`));
    }
    if (issues.length === before) {
      fields.push({
        key: raw["key"] as string,
        description: raw["description"] as string,
        type: raw["type"] as ConfigField["type"],
        ...(typeof raw["required"] === "boolean" ? { required: raw["required"] } : {}),
        ...(typeof raw["secret"] === "boolean" ? { secret: raw["secret"] } : {}),
      });
    }
  });
  return { issues, value: fields };
};

const namespaceIssue = (violation: NamespaceViolation): Issue => ({
  namespace: violation,
  text:
    violation.kind === "reserved"
      ? `commands[${violation.path}]: o nome é reservado da CLI`
      : `commands[${violation.path}]: fora do prefixo "${violation.prefix}"`,
});

const namespaceError = (violation: NamespaceViolation): CliError =>
  violation.kind === "reserved"
    ? sdkErrors.reservedCommandRoot(violation.path)
    : sdkErrors.commandOutsideNamespace(violation.path, violation.prefix);

const run = (value: unknown): Result<AddonManifest, CliError> => {
  if (!isRecord(value)) return err(sdkErrors.invalidManifest(["o manifesto deve ser um objeto"]));
  const addon = typeof value["id"] === "string" ? value["id"] : undefined;
  const apiVersion = value["apiVersion"];

  // A version this SDK does not know defines rules the remaining checks cannot judge (D4).
  if (typeof apiVersion === "number" && !isSupportedApiVersion(apiVersion)) {
    return err(sdkErrors.unsupportedApiVersion(apiVersion, SUPPORTED_API_VERSIONS));
  }

  const issues: Issue[] = [];
  if (!isValidAddonId(value["id"])) {
    issues.push(
      issue(
        `id: deve ser kebab-case minúsculo, começar com letra e ter no máximo ${ADDON_ID_MAX_LENGTH} caracteres`,
      ),
    );
  }
  for (const key of ["name", "version", "description"] as const) {
    if (!isNonEmptyString(value[key])) issues.push(issue(`${key}: deve ser um texto não vazio`));
  }
  if (apiVersion === undefined) issues.push(issue(`apiVersion: obrigatório (use ${API_VERSION})`));
  else if (typeof apiVersion !== "number") issues.push(issue("apiVersion: deve ser um número"));

  const prefix = value["commandPrefix"];
  if (prefix !== undefined && !isValidSegment(prefix)) {
    issues.push(issue("commandPrefix: deve ser kebab-case minúsculo"));
  } else if (typeof prefix === "string" && isReservedRoot(prefix)) {
    issues.push(issue(`commandPrefix: "${prefix}" é um nome reservado da CLI`));
  }

  const commands: CommandDefinition[] = [];
  if (!Array.isArray(value["commands"])) {
    issues.push(issue("commands: deve ser uma lista"));
  } else {
    (value["commands"] as unknown[]).forEach((raw, index) => {
      const checked = checkCommand(raw, index);
      issues.push(...checked.issues);
      if (checked.value !== undefined) commands.push(checked.value);
    });
    issues.push(...checkDuplicatePaths(commands));
    const owner = typeof prefix === "string" ? prefix : addon;
    if (owner !== undefined) {
      for (const command of commands) {
        const violation = checkNamespace(command.path, owner);
        if (violation !== undefined) issues.push(namespaceIssue(violation));
      }
    }
  }

  const permissions =
    value["permissions"] === undefined ? undefined : checkPermissions(value["permissions"]);
  issues.push(...(permissions?.issues ?? []));
  const configFields =
    value["configFields"] === undefined ? undefined : checkConfigFields(value["configFields"]);
  issues.push(...(configFields?.issues ?? []));
  if (value["loadConfigSchema"] !== undefined && typeof value["loadConfigSchema"] !== "function") {
    issues.push(issue("loadConfigSchema: deve ser uma função"));
  }

  if (issues.length > 0) {
    const [first] = issues;
    const onlyNamespace = issues.every((entry) => entry.namespace !== undefined);
    if (onlyNamespace && first?.namespace !== undefined)
      return err(namespaceError(first.namespace));
    return err(
      sdkErrors.invalidManifest(
        issues.map((entry) => entry.text),
        addon,
      ),
    );
  }

  return ok({
    id: value["id"] as string,
    name: value["name"] as string,
    version: value["version"] as string,
    apiVersion: API_VERSION,
    description: value["description"] as string,
    commands,
    ...(permissions?.value === undefined ? {} : { permissions: permissions.value }),
    ...(typeof prefix === "string" ? { commandPrefix: prefix } : {}),
    ...(configFields?.value === undefined ? {} : { configFields: configFields.value }),
    ...(typeof value["loadConfigSchema"] === "function"
      ? {
          loadConfigSchema: value["loadConfigSchema"] as AddonManifest["loadConfigSchema"] & object,
        }
      : {}),
  });
};

/**
 * Decodes an untrusted value into a manifest, reporting every issue at once (D4). Pure and total:
 * it never throws and never calls a loader. Unknown fields (such as `trustTier`) are dropped.
 */
export const validateManifest = (value: unknown): Result<AddonManifest, CliError> => {
  try {
    return run(value);
  } catch {
    return err(sdkErrors.invalidManifest(["o manifesto não pôde ser lido"]));
  }
};
