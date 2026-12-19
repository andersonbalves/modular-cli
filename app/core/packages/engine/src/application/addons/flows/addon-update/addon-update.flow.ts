import { join } from "node:path";
import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";
import { keyOf } from "../../../../domain/discovery/cache-entry.js";
import { installedPackagesOf } from "../../../../domain/discovery/read-installed.js";
import { decodeState } from "../../../../domain/home/decode-state.js";
import { npmViewSelector, pickVersion } from "../../../../domain/install/pick-version.js";
import {
  checkPostStagingPolicy,
  checkPreNpmPolicy,
} from "../../../../domain/install/policy-gate.js";
import { computeTrust, hostOfResolved } from "../../../../domain/policy/compute-trust.js";
import {
  ceilingFor,
  effectivePermissions,
} from "../../../../domain/policy/effective-permissions.js";
import {
  readCurrentGeneration,
  removeStagedGeneration,
  stageGeneration,
  type StagedGeneration,
} from "../../../../adapters/outbound/filesystem/generations-fs.js";
import { takeResourceLocks } from "../../../../adapters/outbound/filesystem/lock-file.js";
import { recoverPendingJournal } from "../../journal-recovery.js";
import type {
  AddonLifecycleDeps,
  PreparedAddonTransaction,
  PreparedPackageItem,
} from "../prepare/prepare.flow.js";

export interface PrepareUpdateOptions {
  readonly packageName?: string;
  readonly registry?: string;
  readonly signal?: AbortSignal;
}

const parseJsonOrUndefined = (text: string | undefined): unknown => {
  if (text === undefined) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/**
 * Prepares an atomic staged update for one or all installed registry addons (REQ-INST-09).
 * Returns `ok(null)` when every selected addon is already at its highest compatible version
 * (nothing is written). If any addon fails before commit, none is committed.
 */
export const prepareUpdate = async (
  deps: AddonLifecycleDeps,
  options: PrepareUpdateOptions = {},
): Promise<Result<PreparedAddonTransaction | null, CliError>> => {
  if (!deps.policy.allowAddonInstall) {
    return err(
      cliError.conflict(
        "ADDON_INSTALL_DISABLED",
        "A instalação de addons está desabilitada pela política da CLI.",
      ),
    );
  }

  const lockOptions =
    deps.filesystemSafe === undefined ? {} : { filesystemSafe: deps.filesystemSafe };
  const lockRes = await takeResourceLocks(
    deps.home.paths.locksDir,
    ["addons"],
    deps.lockMetadata("update"),
    lockOptions,
  );
  if (lockRes.isErr()) return err(lockRes.error);
  const lock = lockRes.value;

  let staged: StagedGeneration | undefined;
  const cleanupAndFail = async (
    error: CliError,
  ): Promise<Result<PreparedAddonTransaction | null, CliError>> => {
    if (staged !== undefined) await removeStagedGeneration(staged.tempDir).catch(() => undefined);
    await lock.release().catch(() => undefined);
    return err(error);
  };

  try {
    const recovered = await recoverPendingJournal(deps.home.paths);
    if (recovered.isErr()) return cleanupAndFail(recovered.error);

    const active = await readCurrentGeneration(deps.home.paths.currentPointer);
    const activeDir =
      active === undefined ? undefined : join(deps.home.paths.generationsDir, String(active));
    const activePkgText =
      activeDir === undefined
        ? undefined
        : await deps.home.readText(join(activeDir, "package.json")).match(
            (v) => v,
            () => undefined,
          );
    const activeLockText =
      activeDir === undefined
        ? undefined
        : await deps.home.readText(join(activeDir, "package-lock.json")).match(
            (v) => v,
            () => undefined,
          );
    const installed =
      activeDir !== undefined &&
      parseJsonOrUndefined(activePkgText) !== undefined &&
      parseJsonOrUndefined(activeLockText) !== undefined
        ? installedPackagesOf(
            parseJsonOrUndefined(activePkgText),
            parseJsonOrUndefined(activeLockText),
            join(activeDir, "node_modules"),
          )
        : [];

    const stateText = await deps.home.readText(deps.home.paths.addonsStateFile).match(
      (v) => v,
      () => undefined,
    );
    const state = decodeState(stateText, deps.home.paths.addonsStateFile).entries;

    const candidates =
      options.packageName !== undefined
        ? installed.filter((pkg) => pkg.packageName === options.packageName)
        : installed.filter((pkg) => (state[pkg.packageName]?.origin ?? "registry") === "registry");

    if (options.packageName !== undefined && candidates.length === 0) {
      return cleanupAndFail(
        cliError.notFound(
          "ADDON_NOT_INSTALLED",
          `O addon ${options.packageName} não está instalado.`,
          {
            details: { package: options.packageName },
          },
        ),
      );
    }

    for (const pkg of candidates) {
      const entry = state[pkg.packageName];
      if (entry?.origin === "tarball") continue;
      const selector = entry?.selector ?? "*";
      const prePolicy = checkPreNpmPolicy(deps.policy, {
        kind: "registry",
        name: pkg.packageName,
        selector,
      });
      if (prePolicy.isErr()) return cleanupAndFail(prePolicy.error);
    }

    const targets: {
      readonly packageName: string;
      readonly selector: string;
      readonly version: string;
    }[] = [];
    for (const pkg of candidates) {
      const entry = state[pkg.packageName];
      if (entry?.origin === "tarball") continue;
      const selector = entry?.selector ?? "*";
      const viewed = await deps.npm.view(pkg.packageName, npmViewSelector(selector), {
        ...(options.registry === undefined ? {} : { registry: options.registry }),
        ...(options.signal === undefined ? {} : { signal: options.signal }),
      });
      if (viewed.isErr()) return cleanupAndFail(viewed.error);

      const picked = pickVersion(viewed.value, selector, deps.hostSdkVersion, pkg.packageName);
      if (picked.isErr()) return cleanupAndFail(picked.error);

      if (picked.value.version !== pkg.version) {
        targets.push({ packageName: pkg.packageName, selector, version: picked.value.version });
      }
    }

    if (targets.length === 0) {
      await lock.release().catch(() => undefined);
      return ok(null);
    }

    staged = await stageGeneration(deps.home.paths);
    const specs = targets.map((t) => `${t.packageName}@${t.version}`);
    const installedRes = await deps.npm.install(staged.tempDir, specs, {
      ...(options.registry === undefined ? {} : { registry: options.registry }),
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    });
    if (installedRes.isErr()) return cleanupAndFail(installedRes.error);

    const stagedPkgText = await deps.home.readText(join(staged.tempDir, "package.json")).match(
      (v) => v,
      () => undefined,
    );
    const stagedLockText = await deps.home
      .readText(join(staged.tempDir, "package-lock.json"))
      .match(
        (v) => v,
        () => undefined,
      );
    const stagedPackages = installedPackagesOf(
      parseJsonOrUndefined(stagedPkgText),
      parseJsonOrUndefined(stagedLockText),
      join(staged.tempDir, "node_modules"),
    );

    const items: PreparedPackageItem[] = [];
    for (const target of targets) {
      const stagedPkg = stagedPackages.find((p) => p.packageName === target.packageName);
      if (stagedPkg === undefined) {
        return cleanupAndFail(
          cliError.internal(
            "NPM_FAILED",
            `O pacote atualizado ${target.packageName} não foi encontrado na geração preparada.`,
          ),
        );
      }

      const inspected = await deps.inspector.inspect({
        generationDir: staged.tempDir,
        packageDir: stagedPkg.directory,
        packageName: stagedPkg.packageName,
        ...(options.signal === undefined ? {} : { signal: options.signal }),
      });
      if (inspected.isErr()) return cleanupAndFail(inspected.error);

      const resolvedHost = hostOfResolved(stagedPkg.resolved);
      const trustTier = computeTrust(deps.policy, {
        packageName: stagedPkg.packageName,
        fromRelease: false,
        origin: "registry",
        resolvedHost,
      });

      const postGate = checkPostStagingPolicy(deps.policy, trustTier);
      if (postGate.isErr()) return cleanupAndFail(postGate.error);

      const existingGrant = state[stagedPkg.packageName]?.grants.env ?? [];
      const existingSpawnGrant = state[stagedPkg.packageName]?.grants.spawn ?? [];
      const ceiling = ceilingFor(deps.policy, { packageName: stagedPkg.packageName, trustTier });
      const evaluated = effectivePermissions(deps.policy, {
        packageName: stagedPkg.packageName,
        trustTier,
        origin: "registry",
        declared: inspected.value.permissions,
        grantedEnv: existingGrant,
        grantedSpawn: existingSpawnGrant,
      });

      items.push({
        packageName: stagedPkg.packageName,
        version: stagedPkg.version,
        origin: "registry",
        selector: target.selector,
        ...(resolvedHost === undefined ? {} : { source: resolvedHost, resolvedHost }),
        trustTier,
        manifest: inspected.value,
        cacheKey: keyOf(stagedPkg),
        ceiling,
        existingGrant,
        existingSpawnGrant,
        declared: inspected.value.permissions,
        effective: evaluated.effective,
        requiresConsent: trustTier === "community",
      });
    }

    return ok({
      operation: "update",
      staged,
      store: deps.store,
      lock,
      items,
    });
  } catch (cause) {
    return cleanupAndFail(
      cliError.internal("UNEXPECTED_FAILURE", "Falha inesperada ao preparar a atualização.", {
        cause,
      }),
    );
  }
};
