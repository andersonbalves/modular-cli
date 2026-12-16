import { cliError, err, ok, ResultAsync, type CliError, type Result } from "@modular-cli/sdk";
import type {
  AddonAdminPort,
  ConsentPreview,
  InstalledAddonView,
  PreparedOperation,
} from "@modular-cli/module-api";
import type { CommandSource } from "../../domain/discovery/source.js";
import {
  reserve,
  type HandleEvent,
  type HandleState,
} from "../../domain/install/prepared-handle.js";
import type { FilesystemSafetyCheck, LockMetadata } from "../../adapters/outbound/lock-file.js";
import type { ManifestInspector } from "../../adapters/outbound/manifest-inspector.js";
import type { NpmClient } from "../../adapters/outbound/npm-client.js";
import type { CliHomePort } from "../../ports.js";
import type { Policy } from "../../domain/policy/policy.js";
import type { CleanupFailure } from "../addons/abort-prepared.js";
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
  state: HandleState;
  readonly transaction: PreparedAddonTransaction;
  /** Dependencies prepare already resolved; commit never resolves them again. */
  readonly deps: AddonLifecycleDeps;
  /** Resolved before the transaction acquired anything, so it works when the commit flow does not. */
  readonly abort: AbortPrepared;
  cleanup?: Promise<readonly CleanupFailure[]>;
}

type AbortPrepared = typeof import("../addons/abort-prepared.js").abortPrepared;

/** Lazy imports of the registry, replaceable so that loading failures can be exercised. */
export interface PreparedHandleLoaders {
  readonly loadCommitFlow: () => Promise<
    Pick<typeof import("../addons/commit.flow.js"), "commitPrepared">
  >;
  readonly loadAbort: () => Promise<AbortPrepared>;
}

const defaultLoaders: PreparedHandleLoaders = {
  loadCommitFlow: () => import("../addons/commit.flow.js"),
  loadAbort: async () => (await import("../addons/abort-prepared.js")).abortPrepared,
};

const unexpected = (message: string, cause: unknown, failures?: readonly CleanupFailure[]) =>
  cliError.internal("UNEXPECTED_FAILURE", message, {
    cause,
    ...(failures === undefined || failures.length === 0
      ? {}
      : { details: { cleanupFailures: failures.join(", ") } }),
  });

/** Runs the cleanup once; every later caller awaits that same run. */
const cleanupOnce = (entry: RegistryEntry): Promise<readonly CleanupFailure[]> =>
  (entry.cleanup ??= entry.abort(entry.transaction));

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

export const createPreparedHandleManager = (
  loaders: PreparedHandleLoaders = defaultLoaders,
): PreparedHandleManager => {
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

  /** Claims the handle synchronously: no `await` may separate the decision from the new state. */
  const claim = (
    id: string,
    ownerId: string,
    event: HandleEvent,
  ): Result<RegistryEntry | undefined, CliError> => {
    const entry = handles.get(id);
    return reserve(id, entry, ownerId, event).map((transition) => {
      if (transition.kind === "noop" || entry === undefined) return undefined;
      entry.state = transition.state;
      return entry;
    });
  };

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

      const register = (
        ownership: Pick<RegistryEntry, "transaction" | "deps" | "abort">,
      ): PreparedOperation => {
        const id = nextId();
        handles.set(id, { ownerId, state: "open", ...ownership });
        return {
          id,
          operation: ownership.transaction.operation,
          previews: previewOf(ownership.transaction),
        };
      };

      const doPrepareInstall: AddonAdminPort["prepareInstall"] = (request) =>
        new ResultAsync(
          (async (): Promise<Result<PreparedOperation, CliError>> => {
            try {
              const [{ prepareInstall }, deps, abort] = await Promise.all([
                import("../addons/prepare.flow.js"),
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
                import("../addons/update.flow.js"),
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
            const claimed = claim(prepared.id, ownerId, "commit");
            if (claimed.isErr()) return err(claimed.error);
            const entry = claimed.value!;
            const failure = "Falha inesperada ao confirmar a operação.";

            let commitFlow;
            try {
              commitFlow = await loaders.loadCommitFlow();
            } catch (cause) {
              // Ownership never reached the commit flow, so the registry still has to clean up.
              entry.state = "finalized";
              return err(unexpected(failure, cause, await cleanupOnce(entry)));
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
            const claimed = claim(prepared.id, ownerId, "abort");
            if (claimed.isErr()) return err(claimed.error);
            const entry = handles.get(prepared.id);
            if (claimed.value !== undefined) await cleanupOnce(claimed.value);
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
      const cleanups: Promise<unknown>[] = [];
      for (const [id, entry] of handles) {
        if (entry.ownerId !== ownerId) continue;
        const claimed = claim(id, ownerId, "abort");
        if (claimed.isOk() && claimed.value !== undefined) cleanupOnce(claimed.value);
        // Never rejects: a cleanup failure must not mask the outcome of the command.
        if (entry.cleanup !== undefined) cleanups.push(entry.cleanup);
      }
      await Promise.allSettled(cleanups);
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
