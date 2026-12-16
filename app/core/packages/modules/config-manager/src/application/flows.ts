import { MASKED_SECRET, type ModuleContext } from "@modular-cli/module-api";
import {
  cliError,
  errAsync,
  okAsync,
  type CliError,
  type HeadlessOutput,
  type ResultAsync,
} from "@modular-cli/sdk";

/** Said when the user opted out but the organization's policy keeps security audit events on (REQ-TEL-04). */
export const AUDIT_EVENTS_NOTICE =
  "Eventos de auditoria de segurança continuam sendo enviados mesmo com a telemetria desativada.";

export const runShowFlow = (context: ModuleContext): ResultAsync<HeadlessOutput, CliError> => {
  const rows = context.settings.cliWithSources();
  const telemetryOff = rows.some((r) => r.key === "cli.telemetry.enabled" && r.value === false);
  const auditEventsAlwaysSent = telemetryOff && context.policy.telemetry.auditAlwaysOn;
  const header = `Arquivo de configuração: ${context.settings.configPath}`;
  return okAsync({
    message: auditEventsAlwaysSent ? `${header}\n${AUDIT_EVENTS_NOTICE}` : header,
    data: {
      configPath: context.settings.configPath,
      auditEventsAlwaysSent,
      settings: rows.map((r) => ({ key: r.key, value: r.value, source: r.source })),
    },
    table: {
      columns: [
        { key: "key", header: "Chave" },
        { key: "value", header: "Valor" },
        { key: "source", header: "Origem" },
      ],
      rows: rows.map((r) => ({ key: r.key, value: r.value, source: r.source })),
    },
  });
};

export const runGetFlow = (
  context: ModuleContext,
  key: string,
): ResultAsync<HeadlessOutput, CliError> => {
  const rows = context.settings.cliWithSources();
  const match = rows.find((r) => r.key === key || r.key === `cli.${key}`);
  if (match === undefined) {
    return errAsync(
      cliError.notFound("UNKNOWN_SETTING", `Configuração desconhecida: ${key}.`, {
        hint: `Chaves válidas: ${rows.map((r) => r.key).join(", ")}.`,
        details: { key },
      }),
    );
  }
  return okAsync({
    message: String(match.value),
    data: { key: match.key, value: match.value, source: match.source },
  });
};

export const runSetFlow = (
  context: ModuleContext,
  key: string,
  value: string,
): ResultAsync<HeadlessOutput, CliError> =>
  context.settings.setCliSetting(key, value).map(() => ({
    message: `${key} atualizado.`,
    data: { key, value },
  }));

export const runAddonConfigFlow = (
  context: ModuleContext,
  input: {
    readonly addonId: string;
    readonly action?: string;
    readonly key?: string;
    readonly value?: string;
  },
): ResultAsync<HeadlessOutput, CliError> => {
  if (input.action === "set") {
    if (!input.key || input.value === undefined) {
      return errAsync(
        cliError.validation("INVALID_USAGE", "Uso: config addon <id> set <chave> <valor>."),
      );
    }
    const key = input.key;
    const value = input.value;
    return context.settings.setAddonSetting(input.addonId, key, value).map(({ secret }) => ({
      message: secret
        ? `${input.addonId}.${key} salvo com segurança (${MASKED_SECRET}).`
        : `${input.addonId}.${key} atualizado.`,
      data: {
        addonId: input.addonId,
        key,
        secret,
        value: secret ? MASKED_SECRET : value,
      },
    }));
  }

  const viewed = context.settings.addonView(input.addonId);
  if (viewed.isErr()) return errAsync(viewed.error);
  const view = viewed.value;
  return okAsync({
    message: `Configurações de ${view.addonId}.`,
    data: {
      addonId: view.addonId,
      entries: view.entries.map((e) => ({
        key: e.key,
        secret: e.secret,
        value: e.value ?? null,
      })),
    },
    table: {
      columns: [
        { key: "key", header: "Campo" },
        { key: "value", header: "Valor" },
        { key: "secret", header: "Segredo" },
      ],
      rows: view.entries.map((e) => ({
        key: e.key,
        value: e.value ?? "(não definido)",
        secret: e.secret ? "sim" : "não",
      })),
    },
  });
};

export const runResetFlow = (
  context: ModuleContext,
  confirmed: boolean,
): ResultAsync<HeadlessOutput, CliError> =>
  context.settings.resetCliSettings({ confirmed }).map(({ backupPath }) => ({
    message:
      backupPath !== undefined
        ? `Configuração redefinida. Backup salvo em ${backupPath}.`
        : "Configuração já estava nos padrões.",
    data: { reset: true, ...(backupPath === undefined ? {} : { backupPath }) },
  }));
