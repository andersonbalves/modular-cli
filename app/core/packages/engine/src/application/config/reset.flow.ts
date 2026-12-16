import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import { takeResourceLocks } from "../../adapters/outbound/filesystem/lock-file.js";
import { backupConfigFile } from "../../adapters/outbound/filesystem/yaml-editor.js";
import type { ConfigFlowDeps } from "./set-setting.flow.js";

export interface ResetConfigResult {
  readonly backupPath?: string;
}

/**
 * Resets CLI configuration by moving `config.yaml` to a timestamped backup next to it under the
 * `config` lock. Never touches `state/` or `addons/`. Requires explicit confirmation (REQ-CFG-05).
 */
export const resetConfigFlow = async (
  deps: ConfigFlowDeps,
  options: { readonly confirmed: boolean },
): Promise<Result<ResetConfigResult, CliError>> => {
  if (!options.confirmed) {
    return err(
      cliError.validation("CONFIRMATION_REQUIRED", "Confirme a redefinição de config.yaml.", {
        hint: "Confirme com --yes.",
      }),
    );
  }

  const lockOptions =
    deps.filesystemSafe === undefined ? {} : { filesystemSafe: deps.filesystemSafe };
  const lockRes = await takeResourceLocks(
    deps.home.paths.locksDir,
    ["config"],
    deps.lockMetadata("config reset"),
    lockOptions,
  );
  if (lockRes.isErr()) return err(lockRes.error);
  const lock = lockRes.value;

  try {
    const backupPath = await backupConfigFile(deps.home.paths.configFile, deps.now());
    return ok(backupPath === undefined ? {} : { backupPath });
  } finally {
    await lock.release().catch(() => undefined);
  }
};
