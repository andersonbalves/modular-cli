import {
  isValidEnvName,
  isValidExecutableName,
  type CliError,
  type Result,
  err,
  ok,
} from "@modular-cli/sdk";
import { engineErrors } from "../errors/engine-errors.js";
import {
  ANY_ENV,
  type CatalogEntry,
  type PermissionCeiling,
  type Policy,
  type PolicyModule,
} from "./policy.js";

type Raw = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Raw =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "";

const HOST_PATTERN = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:[0-9]{1,5})?$/;

const decodeCeiling = (
  value: unknown,
  where: string,
  issues: string[],
): PermissionCeiling | undefined => {
  if (!isRecord(value)) {
    issues.push(`${where}: deve ser um objeto`);
    return undefined;
  }
  const before = issues.length;
  if (typeof value["auth"] !== "boolean") issues.push(`${where}.auth: deve ser booleano`);
  const env = value["env"];
  if (!Array.isArray(env)) {
    issues.push(`${where}.env: deve ser uma lista`);
  } else {
    env.forEach((name: unknown, index) => {
      if (name !== ANY_ENV && !isValidEnvName(name)) {
        issues.push(`${where}.env[${index}]: nome de variável inválido`);
      }
    });
  }
  const spawn = value["spawn"];
  if (!Array.isArray(spawn)) {
    issues.push(`${where}.spawn: deve ser uma lista`);
  } else {
    spawn.forEach((name: unknown, index) => {
      if (name !== ANY_ENV && !isValidExecutableName(name)) {
        issues.push(`${where}.spawn[${index}]: nome de executável inválido`);
      }
    });
  }
  if (issues.length > before) return undefined;
  return {
    auth: value["auth"] as boolean,
    env: [...(env as string[])],
    spawn: [...(spawn as string[])],
  };
};

const decodeModule = (
  value: unknown,
  index: number,
  issues: string[],
): PolicyModule | undefined => {
  const where = `modules[${index}]`;
  if (!isRecord(value)) {
    issues.push(`${where}: deve ser um objeto`);
    return undefined;
  }
  if (!isText(value["packageName"]))
    issues.push(`${where}.packageName: deve ser um texto não vazio`);
  const ceiling = decodeCeiling(value["ceiling"], `${where}.ceiling`, issues);
  return isText(value["packageName"]) && ceiling !== undefined
    ? { packageName: value["packageName"], ceiling }
    : undefined;
};

const decodeEntry = (value: unknown, index: number, issues: string[]): CatalogEntry | undefined => {
  const where = `catalog[${index}]`;
  if (!isRecord(value)) {
    issues.push(`${where}: deve ser um objeto`);
    return undefined;
  }
  const before = issues.length;
  for (const key of ["packageName", "label", "category", "summary"] as const) {
    if (!isText(value[key])) issues.push(`${where}.${key}: deve ser um texto não vazio`);
  }
  if (typeof value["builtin"] !== "boolean") issues.push(`${where}.builtin: deve ser booleano`);
  const scripts = value["installScripts"] ?? [];
  if (!Array.isArray(scripts) || !scripts.every(isText)) {
    issues.push(`${where}.installScripts: deve ser uma lista de nomes de pacote`);
  }
  const ceiling = decodeCeiling(value["ceiling"], `${where}.ceiling`, issues);
  if (issues.length > before || ceiling === undefined) return undefined;
  return {
    packageName: value["packageName"] as string,
    label: value["label"] as string,
    category: value["category"] as string,
    summary: value["summary"] as string,
    builtin: value["builtin"] as boolean,
    ceiling,
    installScripts: [...(scripts as string[])],
  };
};

const decodeList = <T>(
  value: unknown,
  where: string,
  decodeItem: (item: unknown, index: number, issues: string[]) => T | undefined,
  issues: string[],
): T[] => {
  if (!Array.isArray(value)) {
    issues.push(`${where}: deve ser uma lista`);
    return [];
  }
  return value.flatMap((item: unknown, index) => {
    const decoded = decodeItem(item, index, issues);
    return decoded === undefined ? [] : [decoded];
  });
};

const decodeHost = (value: unknown, index: number, issues: string[]): string | undefined => {
  if (typeof value === "string" && HOST_PATTERN.test(value)) return value;
  issues.push(`trustedRegistries[${index}]: host inválido (use host ou host:porta, em minúsculas)`);
  return undefined;
};

const findDuplicates = (names: readonly string[]): string[] =>
  names.filter((name, index) => names.indexOf(name) !== index);

const decodeIdentity = (value: unknown, issues: string[]): Policy["identity"] | undefined => {
  if (!isRecord(value)) {
    issues.push("identity: deve ser um objeto");
    return undefined;
  }
  const issuer = value["issuer"];
  const parsed = typeof issuer === "string" && URL.canParse(issuer) ? new URL(issuer) : undefined;
  if (
    !parsed ||
    (parsed.protocol !== "https:" &&
      !(parsed.protocol === "http:" && ["localhost", "127.0.0.1"].includes(parsed.hostname)))
  ) {
    issues.push("identity.issuer: URL https obrigatória fora do loopback");
  }
  const clientId = value["clientId"];
  if (!isText(clientId)) issues.push("identity.clientId: deve ser um texto não vazio");
  const scopes = value["scopes"];
  if (!Array.isArray(scopes) || !scopes.every(isText))
    issues.push("identity.scopes: deve ser uma lista de textos");
  const audiences = value["audiences"];
  if (
    !Array.isArray(audiences) ||
    !audiences.every((host: unknown) => typeof host === "string" && HOST_PATTERN.test(host))
  )
    issues.push("identity.audiences: deve ser uma lista de hosts");
  const browser = value["browser"];
  if (browser !== "open" && browser !== "headless")
    issues.push("identity.browser: adaptador inválido");
  if (
    !parsed ||
    !isText(clientId) ||
    !Array.isArray(scopes) ||
    !scopes.every(isText) ||
    !Array.isArray(audiences) ||
    !audiences.every((host: unknown) => typeof host === "string" && HOST_PATTERN.test(host)) ||
    (browser !== "open" && browser !== "headless")
  )
    return undefined;
  return {
    issuer: parsed.href.replace(/\/$/, ""),
    clientId,
    scopes: [...scopes],
    audiences: [...audiences],
    browser,
  };
};

const decodeTelemetry = (value: unknown, issues: string[]): Policy["telemetry"] | undefined => {
  if (!isRecord(value)) {
    issues.push("telemetry: deve ser um objeto");
    return undefined;
  }
  const before = issues.length;
  const endpoint = value["endpoint"];
  const parsed =
    typeof endpoint === "string" && URL.canParse(endpoint) ? new URL(endpoint) : undefined;
  if (parsed === undefined || (parsed.protocol !== "https:" && parsed.protocol !== "http:")) {
    issues.push("telemetry.endpoint: deve ser uma URL http ou https");
  }
  const targets = value["propagationTargets"];
  if (!Array.isArray(targets)) {
    issues.push("telemetry.propagationTargets: deve ser uma lista de hosts");
  } else {
    targets.forEach((host: unknown, index) => {
      if (typeof host !== "string" || !HOST_PATTERN.test(host)) {
        issues.push(
          `telemetry.propagationTargets[${index}]: host inválido (use host ou host:porta, em minúsculas)`,
        );
      }
    });
  }
  const limit = value["outboxMaxBytes"];
  if (typeof limit !== "number" || !Number.isSafeInteger(limit) || limit <= 0) {
    issues.push("telemetry.outboxMaxBytes: deve ser um inteiro positivo");
  }
  const rate = value["sampleRate"];
  if (typeof rate !== "number" || !(rate >= 0 && rate <= 1)) {
    issues.push("telemetry.sampleRate: deve ser um número entre 0 e 1");
  }
  if (typeof value["auditAlwaysOn"] !== "boolean") {
    issues.push("telemetry.auditAlwaysOn: deve ser booleano");
  }
  if (issues.length > before || parsed === undefined) return undefined;
  return {
    endpoint: parsed.href.replace(/\/$/, ""),
    propagationTargets: [...(targets as string[])],
    outboxMaxBytes: limit as number,
    sampleRate: rate as number,
    auditAlwaysOn: value["auditAlwaysOn"] as boolean,
  };
};

/** Decodes whatever a policy source returned. Total: never throws (REQ-POL-02). */
export const validatePolicy = (raw: unknown): Result<Policy, CliError> => {
  if (!isRecord(raw)) return err(engineErrors.invalidPolicy(["a política deve ser um objeto"]));
  const issues: string[] = [];
  const identity = decodeIdentity(raw["identity"], issues);
  const telemetry = decodeTelemetry(raw["telemetry"], issues);
  const modules = decodeList(raw["modules"], "modules", decodeModule, issues);
  const catalog = decodeList(raw["catalog"], "catalog", decodeEntry, issues);
  const trustedRegistries = decodeList(
    raw["trustedRegistries"],
    "trustedRegistries",
    decodeHost,
    issues,
  );
  for (const flag of ["allowAddonInstall", "allowCommunityAddons"] as const) {
    if (typeof raw[flag] !== "boolean") issues.push(`${flag}: deve ser booleano`);
  }
  const communityCeiling = decodeCeiling(raw["communityCeiling"], "communityCeiling", issues);
  if (communityCeiling?.auth === true) {
    issues.push("communityCeiling.auth: addons da comunidade nunca recebem auth");
  }
  for (const name of findDuplicates([...modules, ...catalog].map((item) => item.packageName))) {
    issues.push(`pacote duplicado: ${name}`);
  }
  if (
    issues.length > 0 ||
    communityCeiling === undefined ||
    identity === undefined ||
    telemetry === undefined
  )
    return err(engineErrors.invalidPolicy(issues));
  return ok({
    identity,
    telemetry,
    modules,
    catalog,
    trustedRegistries,
    allowAddonInstall: raw["allowAddonInstall"] as boolean,
    allowCommunityAddons: raw["allowCommunityAddons"] as boolean,
    communityCeiling,
  });
};
