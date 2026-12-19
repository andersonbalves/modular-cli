import { isValidEnvName, isValidExecutableName } from "@modular-cli/sdk";
import type { AddonOrigin } from "@modular-cli/module-api";
import { warning, type HostWarning } from "./warnings.js";

export const STATE_SCHEMA_VERSION = 1;

/** What the CLI recorded about one installed package (REQ-HOME-04). No trust tier, no `auth` grant. */
export interface AddonStateEntry {
  readonly enabled: boolean;
  readonly origin: AddonOrigin;
  readonly source?: string;
  readonly selector?: string;
  readonly installedAt: string;
  readonly grants: { readonly env: readonly string[]; readonly spawn: readonly string[] };
}

export interface DecodedState {
  readonly entries: Readonly<Record<string, AddonStateEntry>>;
  readonly warnings: readonly HostWarning[];
}

/** Encode the state including each registry addon's original update selector. */
export const encodeState = (entries: Readonly<Record<string, AddonStateEntry>>): string =>
  `${JSON.stringify({ schemaVersion: STATE_SCHEMA_VERSION, addons: entries }, null, 2)}\n`;

const ORIGINS: readonly unknown[] = ["registry", "tarball", "local"];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const decodeEntry = (
  packageName: string,
  raw: unknown,
  warnings: HostWarning[],
): AddonStateEntry | undefined => {
  const reject = (reason: string): undefined => {
    warnings.push(
      warning(
        "STATE_INVALID_ENTRY",
        `Entrada inválida para ${packageName} em state/addons.json (${reason}); ignorada.`,
      ),
    );
    return undefined;
  };
  if (!isRecord(raw)) return reject("deve ser um objeto");
  if (typeof raw["enabled"] !== "boolean") return reject("enabled deve ser verdadeiro ou falso");
  if (!ORIGINS.includes(raw["origin"])) return reject("origin desconhecida");
  if (typeof raw["installedAt"] !== "string") return reject("installedAt deve ser um texto");
  if (raw["source"] !== undefined && typeof raw["source"] !== "string") {
    return reject("source deve ser um texto");
  }
  if (
    raw["selector"] !== undefined &&
    (typeof raw["selector"] !== "string" || raw["selector"].trim() === "")
  ) {
    return reject("selector deve ser um texto não vazio");
  }
  const grants = raw["grants"] ?? {};
  if (!isRecord(grants)) return reject("grants deve ser um objeto");
  const env = grants["env"] ?? [];
  if (!Array.isArray(env) || !env.every((name) => isValidEnvName(name))) {
    return reject("grants.env deve listar nomes de variáveis válidos");
  }
  // Absent in files written before `spawn` existed: it decodes as no grant.
  const spawn = grants["spawn"] ?? [];
  if (!Array.isArray(spawn) || !spawn.every((name) => isValidExecutableName(name))) {
    return reject("grants.spawn deve listar nomes de executáveis válidos");
  }
  if (raw["origin"] === "registry" && raw["selector"] === undefined) {
    warnings.push(
      warning(
        "STATE_SELECTOR_MISSING",
        `Addon ${packageName} sem faixa registrada; usando * nas atualizações.`,
      ),
    );
  }
  return {
    enabled: raw["enabled"],
    origin: raw["origin"] as AddonOrigin,
    ...(typeof raw["source"] === "string" ? { source: raw["source"] } : {}),
    ...(raw["origin"] === "registry"
      ? { selector: typeof raw["selector"] === "string" ? raw["selector"] : "*" }
      : {}),
    installedAt: raw["installedAt"],
    // Any `auth` grant in the file is ignored: community addons never receive it (ADR 0009).
    grants: { env: [...(env as string[])], spawn: [...(spawn as string[])] },
  };
};

/**
 * Decodes `state/addons.json`. `text` is `undefined` when the file is absent.
 * A newer schema version yields no entries (every addon enabled without grants) plus a warning.
 */
export const decodeState = (text: string | undefined, file: string): DecodedState => {
  const empty: DecodedState = { entries: {}, warnings: [] };
  if (text === undefined) return empty;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return {
      entries: {},
      warnings: [
        warning(
          "STATE_UNPARSEABLE",
          `Não foi possível ler ${file}: JSON inválido; ignorando o estado.`,
        ),
      ],
    };
  }
  if (!isRecord(raw) || typeof raw["schemaVersion"] !== "number") {
    return {
      entries: {},
      warnings: [
        warning("STATE_UNPARSEABLE", `${file} não tem schemaVersion válido; ignorando o estado.`),
      ],
    };
  }
  if (raw["schemaVersion"] > STATE_SCHEMA_VERSION) {
    return {
      entries: {},
      warnings: [
        warning(
          "STATE_NEWER_SCHEMA",
          `${file} vem de uma versão mais nova da CLI (schemaVersion ${raw["schemaVersion"]}); tratando todos os addons como habilitados, sem concessões.`,
        ),
      ],
    };
  }
  const addons = raw["addons"] ?? {};
  if (!isRecord(addons)) {
    return {
      entries: {},
      warnings: [
        warning("STATE_UNPARSEABLE", `${file}: "addons" deve ser um objeto; ignorando o estado.`),
      ],
    };
  }
  const warnings: HostWarning[] = [];
  const entries: Record<string, AddonStateEntry> = {};
  for (const [packageName, value] of Object.entries(addons)) {
    const entry = decodeEntry(packageName, value, warnings);
    if (entry !== undefined) entries[packageName] = entry;
  }
  return { entries, warnings };
};
