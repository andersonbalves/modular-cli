import { ResultAsync } from "@modular-cli/sdk";
import type { AdapterProviders } from "../ports.js";

/** Module loaders of the concrete adapters; replaceable so tests can observe that none ran. */
export interface ProviderLoaders {
  readonly npm: () => Promise<typeof import("../adapters/outbound/registry/npm-client.js")>;
  readonly inspector: () => Promise<
    typeof import("../adapters/outbound/inspection/manifest-inspector.js")
  >;
  readonly lifecycleStore: () => Promise<typeof import("./lifecycle-store.js")>;
  readonly scaffold: () => Promise<
    typeof import("../adapters/outbound/filesystem/scaffold-writer.js")
  >;
  readonly session: () => Promise<typeof import("../adapters/outbound/auth/session-port.js")>;
  readonly installation: () => Promise<
    typeof import("../adapters/outbound/self/installation-port.js")
  >;
}

const defaultLoaders: ProviderLoaders = {
  npm: () => import("../adapters/outbound/registry/npm-client.js"),
  inspector: () => import("../adapters/outbound/inspection/manifest-inspector.js"),
  lifecycleStore: () => import("./lifecycle-store.js"),
  scaffold: () => import("../adapters/outbound/filesystem/scaffold-writer.js"),
  session: () => import("../adapters/outbound/auth/session-port.js"),
  installation: () => import("../adapters/outbound/self/installation-port.js"),
};

export interface DeferredProviderOptions {
  /** The bundled npm (`node <npm-cli.js>`); the `npm` on `PATH` when absent. */
  readonly npmCommand?: { readonly node: string; readonly cli: string };
  readonly loaders?: ProviderLoaders;
}

/** Memoizes a successful load for the invocation; a failed one is retried on the next call. */
const once = <T>(load: () => Promise<T>): (() => Promise<T>) => {
  let pending: Promise<T> | undefined;
  return () =>
    (pending ??= load().catch((cause: unknown) => {
      pending = undefined;
      throw cause;
    }));
};

/**
 * Composition root of the engine's concrete adapters (REQ-GATE-11): builds deferred providers that
 * the cli's `wire.ts` hands to `createEngine`. Building them loads nothing.
 */
export const createDeferredProviders = (
  options: DeferredProviderOptions = {},
): AdapterProviders => {
  const loaders = options.loaders ?? defaultLoaders;
  const command = options.npmCommand;
  return {
    npm: once(async () => {
      const { createNpmClient } = await loaders.npm();
      return command === undefined
        ? createNpmClient()
        : createNpmClient({ npmBin: command.node, npmArgs: [command.cli] });
    }),
    inspector: once(async () => (await loaders.inspector()).createManifestInspector()),
    lifecycleStore: async (paths) => (await loaders.lifecycleStore()).createLifecycleStore(paths),
    scaffold: {
      writeProject: (dir, files) =>
        new ResultAsync(loaders.scaffold().then((mod) => mod.writeScaffoldProject(dir, files))),
    },
    session: async (input) => (await loaders.session()).createSessionPort(input),
    installation: async (input) => (await loaders.installation()).createInstallationPort(input),
  };
};
