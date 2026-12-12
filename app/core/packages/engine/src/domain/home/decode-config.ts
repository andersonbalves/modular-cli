import { parseDocument } from "yaml";
import { warning, type HostWarning } from "./warnings.js";

export interface CliSettings {
  readonly theme: string;
  readonly telemetryEnabled: boolean;
  readonly showFarewell: boolean;
}

export type AddonSections = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

export interface DecodedConfig {
  readonly settings: CliSettings;
  readonly addonSections: AddonSections;
  readonly warnings: readonly HostWarning[];
}

export const DEFAULT_CLI_SETTINGS: CliSettings = {
  theme: "dark",
  telemetryEnabled: true,
  showFarewell: true,
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const CLI_KEYS = ["theme", "telemetry", "showFarewell"] as const;

const decodeCliSection = (cli: unknown, warnings: HostWarning[]): CliSettings => {
  if (cli === undefined || cli === null) return DEFAULT_CLI_SETTINGS;
  if (!isRecord(cli)) {
    warnings.push(
      warning(
        "CONFIG_INVALID_VALUE",
        "Valor inválido em cli: deve ser um mapa; usando os padrões.",
      ),
    );
    return DEFAULT_CLI_SETTINGS;
  }
  for (const key of Object.keys(cli)) {
    if (!(CLI_KEYS as readonly string[]).includes(key)) {
      warnings.push(warning("CONFIG_UNKNOWN_KEY", `Chave desconhecida em cli: ${key} (ignorada).`));
    }
  }
  const invalid = (path: string, expected: string): void => {
    warnings.push(
      warning(
        "CONFIG_INVALID_VALUE",
        `Valor inválido em ${path}: esperado ${expected}; usando o padrão.`,
      ),
    );
  };

  let theme = DEFAULT_CLI_SETTINGS.theme;
  if (cli["theme"] !== undefined) {
    if (typeof cli["theme"] === "string" && cli["theme"].trim() !== "") theme = cli["theme"];
    else invalid("cli.theme", "um texto");
  }

  let showFarewell = DEFAULT_CLI_SETTINGS.showFarewell;
  if (cli["showFarewell"] !== undefined) {
    if (typeof cli["showFarewell"] === "boolean") showFarewell = cli["showFarewell"];
    else invalid("cli.showFarewell", "verdadeiro ou falso");
  }

  let telemetryEnabled = DEFAULT_CLI_SETTINGS.telemetryEnabled;
  const telemetry = cli["telemetry"];
  if (telemetry !== undefined) {
    if (!isRecord(telemetry)) {
      invalid("cli.telemetry", "um mapa");
    } else {
      for (const key of Object.keys(telemetry)) {
        if (key !== "enabled") {
          warnings.push(
            warning(
              "CONFIG_UNKNOWN_KEY",
              `Chave desconhecida em cli.telemetry: ${key} (ignorada).`,
            ),
          );
        }
      }
      if (telemetry["enabled"] !== undefined) {
        if (typeof telemetry["enabled"] === "boolean") telemetryEnabled = telemetry["enabled"];
        else invalid("cli.telemetry.enabled", "verdadeiro ou falso");
      }
    }
  }
  return { theme, telemetryEnabled, showFarewell };
};

/**
 * Decodes the contents of `config.yaml` (REQ-HOME-03). `text` is `undefined` when the file does not exist.
 * Total: unparseable or malformed input yields defaults plus warnings, never an exception.
 */
export const decodeConfig = (text: string | undefined, file: string): DecodedConfig => {
  const defaults: DecodedConfig = {
    settings: DEFAULT_CLI_SETTINGS,
    addonSections: {},
    warnings: [],
  };
  if (text === undefined || text.trim() === "") return defaults;
  const warnings: HostWarning[] = [];
  let value: unknown;
  try {
    const document = parseDocument(text);
    const [problem] = document.errors;
    if (problem !== undefined) {
      const line = problem.linePos?.[0]?.line;
      return {
        ...defaults,
        warnings: [
          warning(
            "CONFIG_UNPARSEABLE",
            `Não foi possível ler ${file}${line === undefined ? "" : ` (linha ${line})`}: YAML inválido; usando os padrões.`,
          ),
        ],
      };
    }
    value = document.toJS();
  } catch {
    return {
      ...defaults,
      warnings: [
        warning(
          "CONFIG_UNPARSEABLE",
          `Não foi possível ler ${file}: YAML inválido; usando os padrões.`,
        ),
      ],
    };
  }
  if (value === null || value === undefined) return defaults;
  if (!isRecord(value)) {
    return {
      ...defaults,
      warnings: [
        warning("CONFIG_INVALID_VALUE", `${file}: o conteúdo deve ser um mapa; usando os padrões.`),
      ],
    };
  }
  const settings = decodeCliSection(value["cli"], warnings);
  const addonSections: Record<string, Readonly<Record<string, unknown>>> = {};
  for (const [key, section] of Object.entries(value)) {
    if (key === "cli") continue;
    if (isRecord(section)) addonSections[key] = section;
    else if (section !== null && section !== undefined) {
      warnings.push(
        warning("CONFIG_INVALID_VALUE", `Seção ${key} em ${file} deve ser um mapa (ignorada).`),
      );
    }
  }
  return { settings, addonSections, warnings };
};
