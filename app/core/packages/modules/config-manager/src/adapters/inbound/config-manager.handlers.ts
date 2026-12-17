import type { ModuleContext } from "@modular-cli/module-api";
import { cliError, errAsync, type HeadlessModule } from "@modular-cli/sdk";
import {
  runAddonConfigFlow,
  runGetFlow,
  runResetFlow,
  runSetFlow,
  runShowFlow,
} from "../../application/config-manager.flows.js";

const asModule = (context: unknown): ModuleContext => context as ModuleContext;
const str = (v: unknown): string | undefined =>
  typeof v === "string" && v.length > 0 ? v : undefined;

export const showHandler: HeadlessModule = {
  execute(_input, context) {
    return runShowFlow(asModule(context));
  },
};

export const getHandler: HeadlessModule = {
  execute(input, context) {
    const key = str(input.args["key"]);
    if (!key) return errAsync(cliError.validation("INVALID_USAGE", "Informe a chave."));
    return runGetFlow(asModule(context), key);
  },
};

export const setHandler: HeadlessModule = {
  execute(input, context) {
    const key = str(input.args["key"]);
    const value = str(input.args["value"]);
    if (!key || value === undefined) {
      return errAsync(cliError.validation("INVALID_USAGE", "Uso: config set <chave> <valor>."));
    }
    return runSetFlow(asModule(context), key, value);
  },
};

export const addonConfigHandler: HeadlessModule = {
  execute(input, context) {
    const addonId = str(input.args["id"]);
    if (!addonId) return errAsync(cliError.validation("INVALID_USAGE", "Informe o ID do addon."));
    const action = str(input.args["action"]);
    const key = str(input.args["key"]);
    const value = str(input.args["value"]);
    return runAddonConfigFlow(asModule(context), {
      addonId,
      ...(action === undefined ? {} : { action }),
      ...(key === undefined ? {} : { key }),
      ...(value === undefined ? {} : { value }),
    });
  },
};

export const resetHandler: HeadlessModule = {
  execute(input, context) {
    return runResetFlow(asModule(context), input.options["yes"] === true);
  },
};
