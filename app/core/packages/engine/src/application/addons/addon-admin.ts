import { cliError, err, ok, ResultAsync, type CliError, type Result } from "@modular-cli/sdk";
import type {
  AddonAdminPort,
  InstalledAddonView,
  PreparedOperation,
} from "@modular-cli/module-api";
import type { CommandSource } from "../../domain/discovery/source.js";
import type { FilesystemSafetyCheck, LockMetadata } from "../../adapters/outbound/lock-file.js";
import type { ManifestInspector } from "../../adapters/outbound/manifest-inspector.js";
import type { NpmClient } from "../../adapters/outbound/npm-client.js";
import type { CliHomePort } from "../../ports.js";
import type { Policy } from "../../domain/policy/policy.js";
import { listAddons } from "../admin-reads/list-addons.js";
import type { CleanupFailure } from "./abort-prepared.js";
import type { AddonLifecycleDeps } from "./prepare.flow.js";
import {
  createPreparedHandleRegistry,
  type AbortPrepared,
  type HandleOwnership,
} from "./prepared-handles.js";

/** Lazy imports of the registry, replaceable so that loading failures can be exercised. */
export interface PreparedHandleLoaders {
  readonly loadCommitFlow: () => Promise<Pick<typeof import("./commit.flow.js"), "commitPrepared">>;
  readonly loadAbort: () => Promise<AbortPrepared>;
}

const defaultLoaders: PreparedHandleLoaders = {
  loadCommitFlow: () => import("./commit.flow.js"),
  loadAbort: async () => (await import("./abort-prepared.js")).abortPrepared,
};

const unexpected = (message: string, cause: unknown, failures?: readonly CleanupFailure[]) =>
  cliError.internal("UNEXPECTED_FAILURE", message, {
    cause,
    ...(failures === undefined || failures.length === 0
      ? {}
      : { details: { cleanupFailures: failures.join(", ") } }),
  });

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

/**
 * Write orchestration of the addon administration port (REQ-MOD-05): every write loads its flow
 * lazily and prepared operations go through the shared handle registry.
 */
export interface PreparedHandleManager {
  createPort(
    ownerId: string,
    installed: readonly CommandSource[],
    runtime: AddonWriteRuntime,
  ): AddonAdminPort;
  cleanupOwner(ownerId: string): Promise<void>;
}

export const createPreparedHandleManager = (
  loaders: PreparedHandleLoaders = defaultLoaders,
): PreparedHandleManager => {
  const registry = createPreparedHandleRegistry();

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
      const register = (ownership: HandleOwnership): PreparedOperation =>
        registry.register(ownerId, ownership);

      const doPrepareInstall: AddonAdminPort["prepareInstall"] = (request) =>
        new ResultAsync(
          (async (): Promise<Result<PreparedOperation, CliError>> => {
            try {
              const [{ prepareInstall }, deps, abort] = await Promise.all([
                import("./prepare.flow.js"),
                buildLifecycleDeps(runtime),
                loaders.loadAbort(),
              ]);
              const prepared = await prepareInstall(deps, {
                ...request,
                ...(runtime.signal === undefined ? {} : { signal: runtime.signal }),
              });
              return prepared.map((transaction) => register({ transaction, deps, abort }));
            } catch (cause) {
              return err(unexpected("Falha inesperada ao preparar a instalação.", cause));
            }
          })(),
        );

      const doPrepareUpdate: AddonAdminPort["prepareUpdate"] = (packageName, options) =>
        new ResultAsync(
          (async (): Promise<Result<PreparedOperation | null, CliError>> => {
            try {
              const [{ prepareUpdate }, deps, abort] = await Promise.all([
                import("./update.flow.js"),
                buildLifecycleDeps(runtime),
                loaders.loadAbort(),
              ]);
              const prepared = await prepareUpdate(deps, {
                ...(packageName === undefined ? {} : { packageName }),
                ...(options?.registry === undefined ? {} : { registry: options.registry }),
                ...(runtime.signal === undefined ? {} : { signal: runtime.signal }),
              });
              return prepared.map((transaction) =>
                transaction === null ? null : register({ transaction, deps, abort }),
              );
            } catch (cause) {
              return err(unexpected("Falha inesperada ao preparar a atualização.", cause));
            }
          })(),
        );

      const doCommit: AddonAdminPort["commit"] = (prepared, consent) =>
        new ResultAsync(
          (async (): Promise<Result<readonly InstalledAddonView[], CliError>> => {
            const claimed = registry.claim(prepared.id, ownerId, "commit");
            if (claimed.isErr()) return err(claimed.error);
            const entry = claimed.value!;
            const failure = "Falha inesperada ao confirmar a operação.";

            let commitFlow;
            try {
              commitFlow = await loaders.loadCommitFlow();
            } catch (cause) {
              // Ownership never reached the commit flow, so the registry still has to clean up.
              entry.state = "finalized";
              return err(unexpected(failure, cause, await registry.cleanupOnce(entry)));
            }
            // From here on only `commitPrepared` releases or recovers the transaction.
            try {
              return await commitFlow.commitPrepared(entry.deps, entry.transaction, consent);
            } catch (cause) {
              return err(unexpected(failure, cause));
            } finally {
              entry.state = "finalized";
            }
          })(),
        );

      const doAbort: AddonAdminPort["abort"] = (prepared) =>
        new ResultAsync(
          (async (): Promise<Result<void, CliError>> => {
            const claimed = registry.claim(prepared.id, ownerId, "abort");
            if (claimed.isErr()) return err(claimed.error);
            const entry = registry.get(prepared.id);
            if (claimed.value !== undefined) await registry.cleanupOnce(claimed.value);
            // A repeated abort returns only after the first cleanup is done (REQ-MOD-05).
            else await entry?.cleanup;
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
                import("./uninstall.flow.js"),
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
                import("./rollback.flow.js"),
                buildLifecycleDeps(runtime),
              ]);
              return rollbackAddon(deps);
            })(),
          ),
        setEnabled: (packageName, enabled) =>
          new ResultAsync(
            import("./admin-writes.js").then((mod) =>
              mod.setAddonEnabled(adminDeps, packageName, enabled),
            ),
          ),
        setGrants: (packageName, grants) =>
          new ResultAsync(
            import("./admin-writes.js").then((mod) =>
              mod.setAddonGrants(adminDeps, packageName, grants),
            ),
          ),
      };
    },

    cleanupOwner: (ownerId) => registry.cleanupOwner(ownerId),
  };
};

/** Read-only port for callers without a write runtime (unit tests, reads). */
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
