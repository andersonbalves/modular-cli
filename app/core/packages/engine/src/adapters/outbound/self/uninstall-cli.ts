import { rm } from "node:fs/promises";
import { join } from "node:path";
import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import { removeProfileBlock } from "../../../domain/self/profile-block.js";
import {
  takeLock,
  type FilesystemSafetyCheck,
  type LockMetadata,
} from "../filesystem/lock-file.js";
import { readProfileFile, writeProfileFile } from "./path-integration.js";
import { removeWindowsUserPath } from "./windows-path.js";

export interface UninstallDeps {
  /** CLI home (`MODULAR_CLI_HOME` or the default). */
  readonly home: string;
  /** Directory holding the user's shell profiles. */
  readonly userHome: string;
  readonly platform: string;
  readonly lockMetadata: LockMetadata;
  readonly filesystemSafe?: FilesystemSafetyCheck;
  readonly writeProfile?: (path: string, content: string) => Promise<void>;
  /** Removes the bin directory from the Windows user PATH; defaults to the PowerShell adapter. */
  readonly removeWindowsPath?: (bin: string) => Promise<void>;
}

/** Profiles that `configurePath` may have changed (REQ-INSTL-04). */
const PROFILES = [".bashrc", ".zshrc", join(".config", "fish", "config.fish")] as const;

/** Runtime-owned directories removed on every uninstall; user data is kept unless `purge`. */
const INSTALLATION_DIRECTORIES = ["bin", "runtime", "versions"] as const;

/**
 * Removes the CLI installation (REQ-INSTL-05). Profiles are checked and rewritten first, so a
 * profile that cannot be changed aborts the uninstall before any file is removed.
 * On Windows the user `PATH` entry is removed first, under the same rule: a failure aborts before
 * any file is removed.
 */
export async function uninstallCli(
  deps: UninstallDeps,
  request: { readonly yes: boolean; readonly purge: boolean },
): Promise<Result<void, CliError>> {
  if (!request.yes) return err(cliError.validation("CONFIRMATION_REQUIRED", "Confirme com --yes."));
  const lock = await takeLock(
    join(deps.home, "locks", "self-update.lock"),
    deps.lockMetadata,
    deps.filesystemSafe === undefined ? {} : { filesystemSafe: deps.filesystemSafe },
  );
  if (lock.isErr()) return err(lock.error);
  try {
    const writeProfile = deps.writeProfile ?? writeProfileFile;
    const profileUpdates: { readonly path: string; readonly content: string }[] = [];
    if (deps.platform !== "win32") {
      for (const name of PROFILES) {
        const path = join(deps.userHome, name);
        const text = await readProfileFile(path);
        const content = removeProfileBlock(text);
        if (content !== text) profileUpdates.push({ path, content });
      }
    }
    if (deps.platform === "win32") {
      try {
        await (deps.removeWindowsPath ?? removeWindowsUserPath)(join(deps.home, "bin"));
      } catch {
        return err(
          cliError.internal(
            "PATH_UPDATE_FAILED",
            "Não foi possível remover a CLI do PATH do usuário.",
          ),
        );
      }
    }
    for (const update of profileUpdates) {
      try {
        await writeProfile(update.path, update.content);
      } catch {
        return err(
          cliError.internal("PROFILE_UPDATE_FAILED", `Não foi possível alterar ${update.path}.`),
        );
      }
    }
    if (request.purge) {
      await rm(deps.home, { recursive: true, force: true });
    } else {
      for (const name of INSTALLATION_DIRECTORIES)
        await rm(join(deps.home, name), { recursive: true, force: true });
    }
    return ok(undefined);
  } finally {
    // With `purge` the lock lives inside the removed home; releasing it is then a no-op.
    await lock.value.release().catch(() => undefined);
  }
}
