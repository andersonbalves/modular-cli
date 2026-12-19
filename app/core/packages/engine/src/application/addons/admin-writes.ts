import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import type { CommandSource } from "../../domain/discovery/source.js";
import { decodeState, type AddonStateEntry } from "../../domain/home/decode-state.js";
import { findModule } from "../../domain/policy/compute-trust.js";
import { ceilingAllowsEnv, ceilingAllowsSpawn, type Policy } from "../../domain/policy/policy.js";
import {
  takeResourceLocks,
  type FilesystemSafetyCheck,
  type LockMetadata,
} from "../../adapters/outbound/filesystem/lock-file.js";
import { writeAddonState } from "../../adapters/outbound/filesystem/state-writer.js";
import type { CliHomePort } from "../../ports.js";
import { recoverPendingJournal } from "./journal-recovery.js";

export interface AdminWritesDeps {
  readonly home: CliHomePort;
  readonly policy: Policy;
  readonly installedViews: readonly CommandSource[];
  readonly now: () => string;
  readonly lockMetadata: (command: string) => LockMetadata;
  readonly filesystemSafe?: FilesystemSafetyCheck;
}

/**
 * Sets an installed addon's `enabled` flag in `state/addons.json` under the `addons` lock (REQ-ADM-02).
 * Refuses modules (`MODULE_CANNOT_BE_DISABLED`), rejects unknown packages (`ADDON_NOT_INSTALLED`),
 * and avoids rewriting the state file when the flag is already at the requested value.
 */
export const setAddonEnabled = async (
  deps: AdminWritesDeps,
  packageName: string,
  enabled: boolean,
): Promise<Result<void, CliError>> => {
  if (findModule(deps.policy, packageName) !== undefined) {
    return err(
      cliError.conflict(
        "MODULE_CANNOT_BE_DISABLED",
        "Módulos da CLI não podem ser desabilitados.",
        {
          details: { package: packageName },
        },
      ),
    );
  }

  const lockOptions =
    deps.filesystemSafe === undefined ? {} : { filesystemSafe: deps.filesystemSafe };
  const lockRes = await takeResourceLocks(
    deps.home.paths.locksDir,
    ["addons"],
    deps.lockMetadata(enabled ? "enable" : "disable"),
    lockOptions,
  );
  if (lockRes.isErr()) return err(lockRes.error);
  const lock = lockRes.value;

  try {
    const recovered = await recoverPendingJournal(deps.home.paths);
    if (recovered.isErr()) return err(recovered.error);

    const stateText = await deps.home.readText(deps.home.paths.addonsStateFile).match(
      (v) => v,
      () => undefined,
    );
    const state = decodeState(stateText, deps.home.paths.addonsStateFile).entries;
    const existing = state[packageName];
    const view = deps.installedViews.find((v) => v.packageName === packageName);

    if (existing === undefined && view === undefined) {
      return err(
        cliError.notFound("ADDON_NOT_INSTALLED", `O addon ${packageName} não está instalado.`, {
          details: { package: packageName },
        }),
      );
    }

    const currentEnabled = existing?.enabled ?? view?.enabled ?? true;
    if (currentEnabled === enabled && existing !== undefined) {
      return ok(undefined);
    }

    const nextEntry: AddonStateEntry = existing
      ? { ...existing, enabled }
      : {
          enabled,
          origin: view!.origin ?? "registry",
          ...(view!.installSource === undefined ? {} : { source: view!.installSource }),
          installedAt: view!.installedAt ?? deps.now(),
          grants: { env: [], spawn: [] },
        };

    await writeAddonState(deps.home.paths.addonsStateFile, {
      ...state,
      [packageName]: nextEntry,
    });
    return ok(undefined);
  } finally {
    await lock.release().catch(() => undefined);
  }
};

/**
 * Updates environment variable and executable grants for an installed community addon under the `addons` lock (REQ-ADM-03).
 * Refuses official/builtin addons and any variable not declared by the addon or above the community ceiling.
 */
export const setAddonGrants = async (
  deps: AdminWritesDeps,
  packageName: string,
  grants: { readonly env: readonly string[]; readonly spawn?: readonly string[] },
): Promise<Result<void, CliError>> => {
  const lockOptions =
    deps.filesystemSafe === undefined ? {} : { filesystemSafe: deps.filesystemSafe };
  const lockRes = await takeResourceLocks(
    deps.home.paths.locksDir,
    ["addons"],
    deps.lockMetadata("permissions"),
    lockOptions,
  );
  if (lockRes.isErr()) return err(lockRes.error);
  const lock = lockRes.value;

  try {
    const recovered = await recoverPendingJournal(deps.home.paths);
    if (recovered.isErr()) return err(recovered.error);

    const view = deps.installedViews.find((v) => v.packageName === packageName);
    if (view === undefined) {
      return err(
        cliError.notFound("ADDON_NOT_INSTALLED", `O addon ${packageName} não está instalado.`, {
          details: { package: packageName },
        }),
      );
    }

    if (view.trustTier !== "community") {
      return err(
        cliError.validation(
          "PERMISSION_NOT_GRANTABLE",
          `As permissões de ${packageName} vêm da política da CLI e não podem ser alteradas manualmente.`,
          { details: { package: packageName } },
        ),
      );
    }

    const declaredEnv = new Set(view.declared.env ?? []);
    const uniqueEnv = [...new Set(grants.env)];
    for (const name of uniqueEnv) {
      if (!declaredEnv.has(name) || !ceilingAllowsEnv(deps.policy.communityCeiling, name)) {
        return err(
          cliError.validation(
            "PERMISSION_NOT_GRANTABLE",
            `A permissão ${name} não pode ser concedida a ${packageName}.`,
            { details: { package: packageName, permission: name } },
          ),
        );
      }
    }

    const declaredSpawn = new Set(view.declared.spawn ?? []);
    const stateText = await deps.home.readText(deps.home.paths.addonsStateFile).match(
      (v) => v,
      () => undefined,
    );
    const state = decodeState(stateText, deps.home.paths.addonsStateFile).entries;
    const existing = state[packageName];
    // Omitting `spawn` leaves the executable grants as they were.
    const uniqueSpawn = [...new Set(grants.spawn ?? existing?.grants.spawn ?? [])];
    for (const name of uniqueSpawn) {
      if (!declaredSpawn.has(name) || !ceilingAllowsSpawn(deps.policy.communityCeiling, name)) {
        return err(
          cliError.validation(
            "PERMISSION_NOT_GRANTABLE",
            `A permissão ${name} não pode ser concedida a ${packageName}.`,
            { details: { package: packageName, permission: name } },
          ),
        );
      }
    }
    const currentEnv = existing?.grants.env ?? [];
    const currentSpawn = existing?.grants.spawn ?? [];
    if (
      existing !== undefined &&
      currentEnv.length === uniqueEnv.length &&
      currentEnv.every((v, i) => v === uniqueEnv[i]) &&
      currentSpawn.length === uniqueSpawn.length &&
      currentSpawn.every((v, i) => v === uniqueSpawn[i])
    ) {
      return ok(undefined);
    }

    const nextEntry: AddonStateEntry = existing
      ? { ...existing, grants: { env: uniqueEnv, spawn: uniqueSpawn } }
      : {
          enabled: view.enabled,
          origin: view.origin ?? "registry",
          ...(view.installSource === undefined ? {} : { source: view.installSource }),
          installedAt: view.installedAt ?? deps.now(),
          grants: { env: uniqueEnv, spawn: uniqueSpawn },
        };

    await writeAddonState(deps.home.paths.addonsStateFile, {
      ...state,
      [packageName]: nextEntry,
    });
    return ok(undefined);
  } finally {
    await lock.release().catch(() => undefined);
  }
};
