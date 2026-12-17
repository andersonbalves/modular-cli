import type { ModuleContext, UpdateRequest } from "@modular-cli/module-api";
import { cliError, errAsync, type HeadlessModule } from "@modular-cli/sdk";

export const updateHandler: HeadlessModule = {
  execute: (input, context) => {
    const version = input.options["version"];
    const channel = input.options["channel"];
    if (channel !== undefined && channel !== "latest" && channel !== "dev")
      return errAsync(cliError.validation("INVALID_CHANNEL", "Canal inválido; use latest ou dev."));
    if (typeof version === "string" && channel !== undefined)
      return errAsync(cliError.validation("INVALID_TARGET", "Informe versão ou canal, não ambos."));
    const request: UpdateRequest = {
      ...(typeof version === "string" ? { version } : {}),
      ...(channel === "latest" || channel === "dev" ? { channel } : {}),
    };
    return (context as ModuleContext).installation.update(request).map((result) => ({
      message: result.upToDate
        ? "A CLI já está atualizada."
        : `CLI atualizada para ${result.version}.`,
      data: { ...result },
    }));
  },
};
export const rollbackHandler: HeadlessModule = {
  execute: (_input, context) =>
    (context as ModuleContext).installation.rollback().map((result) => ({
      message: `CLI restaurada para ${result.version}.`,
      data: { ...result },
    })),
};
export const statusHandler: HeadlessModule = {
  execute: (_input, context) =>
    (context as ModuleContext).installation.status().map((result) => ({
      message: `CLI ${result.activeVersion}, Node.js ${result.nodeVersion}.\nVersões instaladas: ${result.installedVersions.join(", ")}.\nCanal: ${result.channel}. PATH: ${result.binOnPath ? "configurado" : "não configurado"}.`,
      data: { ...result },
    })),
};
export const uninstallHandler: HeadlessModule = {
  execute: (input, context) =>
    (context as ModuleContext).installation
      .uninstall({ yes: input.options["yes"] === true, purge: input.options["purge"] === true })
      .map(() => ({ message: "CLI desinstalada.", data: {} })),
};
export const doctorHandler: HeadlessModule = {
  execute: (_input, context) => (context as ModuleContext).queries.run({ kind: "doctor" }),
};
export const commandsHandler: HeadlessModule = {
  execute: (_input, context) => (context as ModuleContext).queries.run({ kind: "commands" }),
};
export const describeHandler: HeadlessModule = {
  execute: (input, context) => {
    const path = input.args["path"];
    return (context as ModuleContext).queries.run({
      kind: "describe",
      path: Array.isArray(path) ? path : [],
    });
  },
};
