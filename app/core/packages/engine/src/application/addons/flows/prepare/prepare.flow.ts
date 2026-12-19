import { join } from "node:path";
import {
  cliError,
  err,
  ok,
  type CliError,
  type GrantedPermissions,
  type PermissionDeclaration,
  type Result,
  type TrustTier,
} from "@modular-cli/sdk";
import type { AddonOrigin, PermissionCeiling } from "@modular-cli/module-api";
import semver from "semver";
import {
  keyOf,
  type CacheKey,
  type ManifestData,
} from "../../../../domain/discovery/cache-entry.js";
import { installedPackagesOf } from "../../../../domain/discovery/read-installed.js";
import type { HomePaths } from "../../../../domain/home/cli-home-layout.js";
import { decodeState } from "../../../../domain/home/decode-state.js";
import { parseInstallSpec } from "../../../../domain/install/install-spec.js";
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
import type { Policy } from "../../../../domain/policy/policy.js";
import type { StagedGeneration } from "../../../../adapters/outbound/filesystem/generations-fs.js";
import type {
  FilesystemSafetyCheck,
  HeldLock,
  LockMetadata,
} from "../../../../adapters/outbound/filesystem/lock-file.js";
import type { ManifestInspector } from "../../../../adapters/outbound/inspection/manifest-inspector.js";
import type { NpmClient } from "../../../../adapters/outbound/registry/npm-client.js";
import type { CliHomePort, LifecycleStorePort } from "../../../../ports.js";

export interface PreparedPackageItem {
  readonly packageName: string;
  readonly version: string;
  readonly origin: AddonOrigin;
  readonly selector?: string;
  readonly source?: string;
  readonly resolvedHost?: string;
  readonly trustTier: TrustTier;
  readonly manifest: ManifestData;
  readonly cacheKey: CacheKey;
  readonly ceiling: PermissionCeiling;
  readonly existingGrant: readonly string[];
  readonly existingSpawnGrant: readonly string[];
  readonly declared: PermissionDeclaration;
  readonly effective: GrantedPermissions;
  readonly requiresConsent: boolean;
}

export interface PreparedAddonTransaction {
  readonly operation: "install" | "update";
  readonly staged: StagedGeneration;
  /**
   * Where commit and cleanup go. Install also stages through it; update still stages with the file
   * system adapters, so it only works with the file system store.
   */
  readonly store: LifecycleStorePort;
  readonly lock: HeldLock;
  readonly items: readonly PreparedPackageItem[];
}

export interface AddonLifecycleDeps {
  readonly home: CliHomePort;
  readonly policy: Policy;
  readonly hostSdkVersion: string;
  readonly cliVersion: string;
  readonly store: LifecycleStorePort;
  readonly npm: NpmClient;
  readonly inspector: ManifestInspector;
  readonly now: () => string;
  readonly lockMetadata: (command: string) => LockMetadata;
  readonly filesystemSafe?: FilesystemSafetyCheck;
}

export interface PrepareInstallOptions {
  readonly spec: string;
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

const readStagedPackages = async (home: CliHomePort, dir: string) => {
  const pkgText = await home.readText(join(dir, "package.json")).match(
    (v) => v,
    () => undefined,
  );
  const lockText = await home.readText(join(dir, "package-lock.json")).match(
    (v) => v,
    () => undefined,
  );
  const pkgJson = parseJsonOrUndefined(pkgText);
  const lockJson = parseJsonOrUndefined(lockText);
  if (pkgJson === undefined || lockJson === undefined) return [];
  return installedPackagesOf(pkgJson, lockJson, join(dir, "node_modules"));
};

const readPackageSdkPeer = async (
  home: CliHomePort,
  packageDir: string,
): Promise<string | undefined> => {
  const text = await home.readText(join(packageDir, "package.json")).match(
    (v) => v,
    () => undefined,
  );
  const parsed = parseJsonOrUndefined(text) as
    | { peerDependencies?: Record<string, unknown> }
    | undefined;
  const range = parsed?.peerDependencies?.["@modular-cli/sdk"];
  return typeof range === "string" ? range : undefined;
};

/**
 * Prepares a staged install transaction: validates spec, checks pre-npm policy, acquires the
 * `addons` lock, replays any pending journal, resolves a compatible version, runs `npm install`
 * into `generations/<n>.tmp` with `--ignore-scripts`, inspects the manifest in a child process,
 * computes trust from the lockfile `resolved` host, and re-checks policy before returning (D2, D9).
 */
export const prepareInstall = async (
  deps: AddonLifecycleDeps,
  options: PrepareInstallOptions,
): Promise<Result<PreparedAddonTransaction, CliError>> => {
  const parsedSpec = parseInstallSpec(options.spec);
  if (parsedSpec.isErr()) return err(parsedSpec.error);
  const spec = parsedSpec.value;

  const preGate = checkPreNpmPolicy(deps.policy, spec);
  if (preGate.isErr()) return err(preGate.error);

  const lockOptions =
    deps.filesystemSafe === undefined ? {} : { filesystemSafe: deps.filesystemSafe };
  const lockRes = await deps.store.lock(deps.lockMetadata("install"), lockOptions);
  if (lockRes.isErr()) return err(lockRes.error);
  const lock = lockRes.value;

  let staged: StagedGeneration | undefined;
  const cleanupAndFail = async (
    error: CliError,
  ): Promise<Result<PreparedAddonTransaction, CliError>> => {
    if (staged !== undefined) await deps.store.discard(staged.tempDir).catch(() => undefined);
    await lock.release().catch(() => undefined);
    return err(error);
  };

  try {
    const recovered = await deps.store.recover();
    if (recovered.isErr()) return cleanupAndFail(recovered.error);

    let npmInstallSpec: string;
    let targetPackageName: string | undefined;
    let selector: string | undefined;

    if (spec.kind === "registry") {
      const viewed = await deps.npm.view(spec.name, npmViewSelector(spec.selector), {
        ...(options.registry === undefined ? {} : { registry: options.registry }),
        ...(options.signal === undefined ? {} : { signal: options.signal }),
      });
      if (viewed.isErr()) return cleanupAndFail(viewed.error);

      const picked = pickVersion(viewed.value, spec.selector, deps.hostSdkVersion, spec.name);
      if (picked.isErr()) return cleanupAndFail(picked.error);

      npmInstallSpec = `${spec.name}@${picked.value.version}`;
      targetPackageName = spec.name;
      selector = spec.selector;
    } else {
      npmInstallSpec = spec.path;
    }

    staged = await deps.store.stage();
    const beforePackages =
      staged.previous === undefined
        ? []
        : await readStagedPackages(
            deps.home,
            join(deps.home.paths.generationsDir, String(staged.previous)),
          );
    const beforeNames = new Set(beforePackages.map((p) => p.packageName));

    const installed = await deps.npm.install(staged.tempDir, [npmInstallSpec], {
      ...(options.registry === undefined ? {} : { registry: options.registry }),
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    });
    if (installed.isErr()) return cleanupAndFail(installed.error);

    const afterPackages = await readStagedPackages(deps.home, staged.tempDir);
    const stagedPkg =
      targetPackageName !== undefined
        ? afterPackages.find((p) => p.packageName === targetPackageName)
        : (afterPackages.find((p) => !beforeNames.has(p.packageName)) ?? afterPackages[0]);

    if (stagedPkg === undefined) {
      return cleanupAndFail(
        cliError.internal(
          "NPM_FAILED",
          `O pacote instalado para ${options.spec} não foi encontrado na geração preparada.`,
        ),
      );
    }

    // For tarballs, verify the staged package's `@modular-cli/sdk` peer range against host SDK (D2).
    if (spec.kind === "tarball") {
      const peerRange = await readPackageSdkPeer(deps.home, stagedPkg.directory);
      if (peerRange === undefined || !semver.satisfies(deps.hostSdkVersion, peerRange)) {
        return cleanupAndFail(
          cliError.conflict(
            "NO_COMPATIBLE_VERSION",
            `Nenhuma versão de ${stagedPkg.packageName} é compatível com esta CLI.`,
            {
              hint: `${stagedPkg.version} (SDK ${peerRange ?? "não declarado"})`,
              details: { package: stagedPkg.packageName },
            },
          ),
        );
      }
    }

    const inspected = await deps.inspector.inspect({
      generationDir: staged.tempDir,
      packageDir: stagedPkg.directory,
      packageName: stagedPkg.packageName,
      ...(options.signal === undefined ? {} : { signal: options.signal }),
    });
    if (inspected.isErr()) return cleanupAndFail(inspected.error);

    const origin: AddonOrigin = spec.kind === "tarball" ? "tarball" : "registry";
    const resolvedHost = origin === "registry" ? hostOfResolved(stagedPkg.resolved) : undefined;
    const trustTier = computeTrust(deps.policy, {
      packageName: stagedPkg.packageName,
      fromRelease: false,
      origin,
      resolvedHost,
    });

    const postGate = checkPostStagingPolicy(deps.policy, trustTier);
    if (postGate.isErr()) return cleanupAndFail(postGate.error);

    const stateText = await deps.home.readText(deps.home.paths.addonsStateFile).match(
      (v) => v,
      () => undefined,
    );
    const existingState = decodeState(stateText, deps.home.paths.addonsStateFile).entries;
    const existingGrant = existingState[stagedPkg.packageName]?.grants.env ?? [];
    const existingSpawnGrant = existingState[stagedPkg.packageName]?.grants.spawn ?? [];
    const ceiling = ceilingFor(deps.policy, { packageName: stagedPkg.packageName, trustTier });
    const evaluated = effectivePermissions(deps.policy, {
      packageName: stagedPkg.packageName,
      trustTier,
      origin,
      declared: inspected.value.permissions,
      grantedEnv: existingGrant,
      grantedSpawn: existingSpawnGrant,
    });

    const item: PreparedPackageItem = {
      packageName: stagedPkg.packageName,
      version: stagedPkg.version,
      origin,
      ...(selector === undefined ? {} : { selector }),
      ...(spec.kind === "tarball"
        ? { source: spec.path }
        : resolvedHost === undefined
          ? {}
          : { source: resolvedHost }),
      ...(resolvedHost === undefined ? {} : { resolvedHost }),
      trustTier,
      manifest: inspected.value,
      cacheKey: keyOf(stagedPkg),
      ceiling,
      existingGrant,
      existingSpawnGrant,
      declared: inspected.value.permissions,
      effective: evaluated.effective,
      requiresConsent: trustTier === "community",
    };

    return ok({
      operation: "install",
      staged,
      store: deps.store,
      lock,
      items: [item],
    });
  } catch (cause) {
    return cleanupAndFail(
      cliError.internal("UNEXPECTED_FAILURE", "Falha inesperada ao preparar a instalação.", {
        cause,
      }),
    );
  }
};

export type { HomePaths };
