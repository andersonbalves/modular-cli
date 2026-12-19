import type { ModuleHeadlessContext } from "@modular-cli/module-api";
import { cliError, errAsync, type HeadlessModule } from "@modular-cli/sdk";
import {
  parseCsvOption,
  runInitAddonFlow,
  runInstallFlow,
  runListFlow,
  runPermissionsFlow,
  runRollbackFlow,
  runSetEnabledFlow,
  runUninstallFlow,
  runUpdateFlow,
} from "../../application/addon-manager.flows.js";

const asModule = (context: unknown): ModuleHeadlessContext => context as ModuleHeadlessContext;
const str = (v: unknown): string | undefined =>
  typeof v === "string" && v.length > 0 ? v : undefined;

export const installHandler: HeadlessModule = {
  execute(input, context) {
    const spec = str(input.args["spec"]);
    if (!spec) {
      return errAsync(cliError.validation("INVALID_INSTALL_SPEC", "Informe o pacote a instalar."));
    }
    const registry = str(input.options["registry"]);
    const trust = input.options["trust"] === true;
    const grantEnv = parseCsvOption(input.options["grant-env"]);
    const grantSpawn = parseCsvOption(input.options["grant-spawn"]);
    return runInstallFlow(asModule(context), {
      spec,
      ...(registry === undefined ? {} : { registry }),
      trust,
      grantEnv,
      grantSpawn,
    });
  },
};

export const updateHandler: HeadlessModule = {
  execute(input, context) {
    const packageName = str(input.args["package"]);
    const registry = str(input.options["registry"]);
    const trust = input.options["trust"] === true;
    const grantEnv = parseCsvOption(input.options["grant-env"]);
    const grantSpawn = parseCsvOption(input.options["grant-spawn"]);
    return runUpdateFlow(asModule(context), {
      ...(packageName === undefined ? {} : { packageName }),
      ...(registry === undefined ? {} : { registry }),
      trust,
      grantEnv,
      grantSpawn,
    });
  },
};

export const uninstallHandler: HeadlessModule = {
  execute(input, context) {
    const packageName = str(input.args["package"]);
    if (!packageName) {
      return errAsync(cliError.validation("INVALID_USAGE", "Informe o pacote a remover."));
    }
    return runUninstallFlow(asModule(context), packageName);
  },
};

export const rollbackHandler: HeadlessModule = {
  execute(_input, context) {
    return runRollbackFlow(asModule(context));
  },
};

export const listHandler: HeadlessModule = {
  execute(_input, context) {
    return runListFlow(asModule(context));
  },
};

export const enableHandler: HeadlessModule = {
  execute(input, context) {
    const packageName = str(input.args["package"]);
    if (!packageName) {
      return errAsync(cliError.validation("INVALID_USAGE", "Informe o pacote a habilitar."));
    }
    return runSetEnabledFlow(asModule(context), packageName, true);
  },
};

export const disableHandler: HeadlessModule = {
  execute(input, context) {
    const packageName = str(input.args["package"]);
    if (!packageName) {
      return errAsync(cliError.validation("INVALID_USAGE", "Informe o pacote a desabilitar."));
    }
    return runSetEnabledFlow(asModule(context), packageName, false);
  },
};

export const permissionsHandler: HeadlessModule = {
  execute(input, context) {
    const packageName = str(input.args["package"]);
    if (!packageName) {
      return errAsync(cliError.validation("INVALID_USAGE", "Informe o pacote."));
    }
    const grantEnv = str(input.options["grant-env"]);
    const revokeEnv = str(input.options["revoke-env"]);
    const grantSpawn = str(input.options["grant-spawn"]);
    const revokeSpawn = str(input.options["revoke-spawn"]);
    return runPermissionsFlow(asModule(context), {
      packageName,
      ...(grantEnv === undefined ? {} : { grantEnv }),
      ...(revokeEnv === undefined ? {} : { revokeEnv }),
      ...(grantSpawn === undefined ? {} : { grantSpawn }),
      ...(revokeSpawn === undefined ? {} : { revokeSpawn }),
    });
  },
};

export const initAddonHandler: HeadlessModule = {
  execute(input, context) {
    const directory = str(input.args["directory"]) ?? "./my-addon";
    const id =
      str(input.options["id"]) ?? directory.replace(/^.*[/\\]/, "").replace(/^@[^/]+\//, "");
    const packageName = str(input.options["package"]) ?? id;
    const description = str(input.options["description"]) ?? `Addon ${id}`;
    const commandPrefix = str(input.options["prefix"]) ?? id;
    return runInitAddonFlow(asModule(context), {
      directory,
      id,
      packageName,
      description,
      commandPrefix,
    });
  },
};
