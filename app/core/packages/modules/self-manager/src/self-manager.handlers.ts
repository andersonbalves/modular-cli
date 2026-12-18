import type { ModuleHeadlessContext, UpdateRequest } from "@modular-cli/module-api";
import { cliError, errAsync, type HeadlessModule, type HeadlessOutput } from "@modular-cli/sdk";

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
    return (context as ModuleHeadlessContext).installation
      .update(request)
      .map((result): HeadlessOutput => ({
        data: { ...result },
        blocks: [
          {
            kind: "status",
            level: result.upToDate ? "info" : "success",
            text: result.upToDate
              ? "A CLI já está atualizada."
              : `CLI atualizada para ${result.version}.`,
          },
        ],
      }));
  },
};
export const rollbackHandler: HeadlessModule = {
  execute: (_input, context) =>
    (context as ModuleHeadlessContext).installation.rollback().map((result): HeadlessOutput => ({
      data: { ...result },
      blocks: [
        { kind: "status", level: "success", text: `CLI restaurada para ${result.version}.` },
      ],
    })),
};
export const statusHandler: HeadlessModule = {
  execute: (_input, context) =>
    (context as ModuleHeadlessContext).installation.status().map((result): HeadlessOutput => ({
      data: { ...result },
      blocks: [
        {
          kind: "keyValue",
          entries: [
            { key: "CLI", value: result.activeVersion },
            { key: "Node.js", value: result.nodeVersion },
            { key: "Versões instaladas", value: result.installedVersions.join(", ") },
            { key: "Canal", value: result.channel },
            { key: "PATH", value: result.binOnPath ? "configurado" : "não configurado" },
          ],
        },
      ],
    })),
};
export const uninstallHandler: HeadlessModule = {
  execute: (input, context) =>
    (context as ModuleHeadlessContext).installation
      .uninstall({ yes: input.options["yes"] === true, purge: input.options["purge"] === true })
      .map((): HeadlessOutput => ({
        data: {},
        blocks: [{ kind: "status", level: "success", text: "CLI desinstalada." }],
      })),
};
export const doctorHandler: HeadlessModule = {
  execute: (_input, context) => (context as ModuleHeadlessContext).queries.run({ kind: "doctor" }),
};
export const commandsHandler: HeadlessModule = {
  execute: (_input, context) =>
    (context as ModuleHeadlessContext).queries.run({ kind: "commands" }),
};
export const describeHandler: HeadlessModule = {
  execute: (input, context) => {
    const path = input.args["path"];
    return (context as ModuleHeadlessContext).queries.run({
      kind: "describe",
      path: Array.isArray(path) ? path : [],
    });
  },
};
