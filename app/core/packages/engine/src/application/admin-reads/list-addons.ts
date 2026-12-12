import { cliError, err, ok, ResultAsync, type CliError, type Result } from "@modular-cli/sdk";
import type {
  AddonAdminPort,
  ConsentPreview,
  InstalledAddonView,
  PreparedOperation,
} from "@modular-cli/module-api";
import type { CommandSource } from "../../domain/discovery/source.js";
import type { FilesystemSafetyCheck, LockMetadata } from "../../adapters/outbound/lock-file.js";
import type { ManifestInspector } from "../../adapters/outbound/manifest-inspector.js";
import type { NpmClient } from "../../adapters/outbound/npm-client.js";
import type { CliHomePort } from "../../ports.js";
import type { Policy } from "../../domain/policy/policy.js";
import type { AddonLifecycleDeps, PreparedAddonTransaction } from "../addons/prepare.flow.js";

const viewOf = (source: CommandSource): InstalledAddonView => ({
  packageName: source.packageName,
  version: source.version ?? "",
  origin: source.origin ?? "registry",
  ...(source.installSource === undefined ? {} : { source: source.installSource }),
  trustTier: source.trustTier,
  enabled: source.enabled,
  ...(source.installedAt === undefined ? {} : { installedAt: source.installedAt }),
  declared: source.declared,
  granted: { env: [...(source.grantedEnv ?? [])] },
  effective: source.effective,
  cache: source.cache,
});

/** Every installed addon, valid or not (REQ-MOD-03). */
export const listAddons = (
  installed: readonly CommandSource[],
): Result<readonly InstalledAddonView[], CliError> => ok(installed.map(viewOf));

interface RegistryEntry {
  readonly ownerId: string;
  readonly transaction: PreparedAddonTransaction;
  state: "open" | "committed" | "aborted";
}

export interface AddonWriteRuntime {
  readonly home: CliHomePort;
  readonly policy: Policy;
  readonly cliVersion: string;
  readonly hostSdkVersion: string;
  readonly now: () => string;
  readonly lockMetadata: (command: string) => LockMetadata;
  readonly getNpm: () => Promise<NpmClient>;
  readonly getInspector: () => Promise<ManifestInspector>;
  readonly signal?: AbortSignal;
  readonly filesystemSafe?: FilesystemSafetyCheck;
}

const previewOf = (tx: PreparedAddonTransaction): readonly ConsentPreview[] =>
  tx.items.map((item) => ({
    packageName: item.packageName,
    version: item.version,
    trustTier: item.trustTier,
    origin: item.origin,
    ...(item.resolvedHost === undefined ? {} : { resolvedHost: item.resolvedHost }),
    declared: item.declared,
    effective: item.effective,
    ceiling: item.ceiling,
    existingGrant: item.existingGrant,
    requiresConsent: item.requiresConsent,
  }));

/**
 * Shared command-scoped registry for two-phase `PreparedOperation` handles (D9, REQ-MOD-05).
 * Enforces command ownership, single-use commit, idempotent abort and automatic cleanup.
 */
export interface PreparedHandleManager {
  createPort(
    ownerId: string,
    installed: readonly CommandSource[],
    runtime: AddonWriteRuntime,
  ): AddonAdminPort;
  cleanupOwner(ownerId: string): Promise<void>;
}

export const createPreparedHandleManager = (): PreparedHandleManager => {
  const handles = new Map<string, RegistryEntry>();
  let sequence = 0;

  const nextId = (): string => {
    sequence += 1;
    return `prep-${sequence}`;
  };

  const buildLifecycleDeps = async (runtime: AddonWriteRuntime): Promise<AddonLifecycleDeps> => ({
    home: runtime.home,
    policy: runtime.policy,
    hostSdkVersion: runtime.hostSdkVersion,
    cliVersion: runtime.cliVersion,
    npm: await runtime.getNpm(),
    inspector: await runtime.getInspector(),
    now: runtime.now,
    lockMetadata: runtime.lockMetadata,
    ...(runtime.filesystemSafe === undefined ? {} : { filesystemSafe: runtime.filesystemSafe }),
  });

  const invalidHandleError = (id: string): CliError =>
    cliError.conflict(
      "INVALID_PREPARED_OPERATION",
      `A operação preparada ${id} não é válida para este comando ou já foi finalizada.`,
      { details: { id } },
    );

  return {
    createPort(ownerId, installed, runtime) {
      const adminDeps = {
        home: runtime.home,
        policy: runtime.policy,
        installedViews: installed,
        now: runtime.now,
        lockMetadata: runtime.lockMetadata,
        ...(runtime.filesystemSafe === undefined ? {} : { filesystemSafe: runtime.filesystemSafe }),
      };

      const doPrepareInstall: AddonAdminPort["prepareInstall"] = (request) =>
        new ResultAsync(
          (async (): Promise<Result<PreparedOperation, CliError>> => {
            const [{ prepareInstall }, deps] = await Promise.all([
              import("../addons/prepare.flow.js"),
              buildLifecycleDeps(runtime),
            ]);
            const prepared = await prepareInstall(deps, {
              ...request,
              ...(runtime.signal === undefined ? {} : { signal: runtime.signal }),
            });
            if (prepared.isErr()) return err(prepared.error);
            const id = nextId();
            handles.set(id, { ownerId, transaction: prepared.value, state: "open" });
            return ok({
              id,
              operation: prepared.value.operation,
              previews: previewOf(prepared.value),
            });
          })(),
        );

      const doPrepareUpdate: AddonAdminPort["prepareUpdate"] = (packageName, options) =>
        new ResultAsync(
          (async (): Promise<Result<PreparedOperation | null, CliError>> => {
            const [{ prepareUpdate }, deps] = await Promise.all([
              import("../addons/update.flow.js"),
              buildLifecycleDeps(runtime),
            ]);
            const prepared = await prepareUpdate(deps, {
              ...(packageName === undefined ? {} : { packageName }),
              ...(options?.registry === undefined ? {} : { registry: options.registry }),
              ...(runtime.signal === undefined ? {} : { signal: runtime.signal }),
            });
            if (prepared.isErr()) return err(prepared.error);
            if (prepared.value === null) return ok(null);
            const id = nextId();
            handles.set(id, { ownerId, transaction: prepared.value, state: "open" });
            return ok({
              id,
              operation: prepared.value.operation,
              previews: previewOf(prepared.value),
            });
          })(),
        );

      const doCommit: AddonAdminPort["commit"] = (prepared, consent) =>
        new ResultAsync(
          (async (): Promise<Result<readonly InstalledAddonView[], CliError>> => {
            const entry = handles.get(prepared.id);
            if (entry === undefined || entry.ownerId !== ownerId || entry.state !== "open") {
              return err(invalidHandleError(prepared.id));
            }
            entry.state = "committed";
            const [{ commitPrepared }, deps] = await Promise.all([
              import("../addons/commit.flow.js"),
              buildLifecycleDeps(runtime),
            ]);
            return commitPrepared(deps, entry.transaction, consent);
          })(),
        );

      const doAbort: AddonAdminPort["abort"] = (prepared) =>
        new ResultAsync(
          (async (): Promise<Result<void, CliError>> => {
            const entry = handles.get(prepared.id);
            if (entry === undefined) return ok(undefined);
            if (entry.ownerId !== ownerId) {
              return err(invalidHandleError(prepared.id));
            }
            if (entry.state !== "open") {
              // Idempotent abort (REQ-MOD-05)
              return ok(undefined);
            }
            entry.state = "aborted";
            const { abortPrepared } = await import("../addons/commit.flow.js");
            await abortPrepared(entry.transaction);
            return ok(undefined);
          })(),
        );

      return {
        list: () => listAddons(installed),
        prepareInstall: doPrepareInstall,
        prepareUpdate: doPrepareUpdate,
        commit: doCommit,
        abort: doAbort,
        install: (request) =>
          doPrepareInstall(request).andThen((prepared) =>
            doCommit(prepared, {
              ...(request.trust === undefined ? {} : { trust: request.trust }),
              ...(request.grantEnv === undefined ? {} : { grantEnv: request.grantEnv }),
            }).map((views) => views[0]!),
          ),
        update: (packageName, options) =>
          doPrepareUpdate(packageName, options).andThen((prepared) => {
            if (prepared === null) return ResultAsync.fromSafePromise(Promise.resolve([]));
            return doCommit(prepared, {
              ...(options?.trust === undefined ? {} : { trust: options.trust }),
              ...(options?.grantEnv === undefined ? {} : { grantEnv: options.grantEnv }),
            });
          }),
        uninstall: (packageName) =>
          new ResultAsync(
            (async () => {
              const [{ uninstallAddon }, deps] = await Promise.all([
                import("../addons/uninstall.flow.js"),
                buildLifecycleDeps(runtime),
              ]);
              return uninstallAddon(
                deps,
                packageName,
                runtime.signal === undefined ? {} : { signal: runtime.signal },
              );
            })(),
          ),
        rollback: () =>
          new ResultAsync(
            (async () => {
              const [{ rollbackAddon }, deps] = await Promise.all([
                import("../addons/rollback.flow.js"),
                buildLifecycleDeps(runtime),
              ]);
              return rollbackAddon(deps);
            })(),
          ),
        setEnabled: (packageName, enabled) =>
          new ResultAsync(
            import("../addons/admin-writes.js").then((mod) =>
              mod.setAddonEnabled(adminDeps, packageName, enabled),
            ),
          ),
        setGrants: (packageName, grants) =>
          new ResultAsync(
            import("../addons/admin-writes.js").then((mod) =>
              mod.setAddonGrants(adminDeps, packageName, grants),
            ),
          ),
      };
    },

    async cleanupOwner(ownerId) {
      let abortFn: ((tx: PreparedAddonTransaction) => Promise<void>) | undefined;
      for (const entry of handles.values()) {
        if (entry.ownerId === ownerId && entry.state === "open") {
          entry.state = "aborted";
          if (abortFn === undefined) {
            abortFn = (await import("../addons/commit.flow.js")).abortPrepared;
          }
          await abortFn(entry.transaction).catch(() => undefined);
        }
      }
    },
  };
};

/** Backwards-compatible helper for read-only/unit tests without custom write runtime. */
export const createAddonAdmin = (
  installed: readonly CommandSource[],
  runtime?: {
    readonly ownerId: string;
    readonly manager: PreparedHandleManager;
    readonly writeRuntime: AddonWriteRuntime;
  },
): AddonAdminPort => {
  if (runtime !== undefined) {
    return runtime.manager.createPort(runtime.ownerId, installed, runtime.writeRuntime);
  }
  const unavailable = () =>
    ResultAsync.fromPromise(
      Promise.reject(
        cliError.internal("WRITE_RUNTIME_UNAVAILABLE", "Runtime de escrita não configurado."),
      ),
      (e) => e as CliError,
    );
  return {
    list: () => listAddons(installed),
    prepareInstall: unavailable,
    prepareUpdate: unavailable,
    commit: unavailable,
    abort: unavailable,
    install: unavailable,
    update: unavailable,
    uninstall: unavailable,
    rollback: unavailable,
    setEnabled: unavailable,
    setGrants: unavailable,
  };
};
