import { ResultAsync, cliError, err, type AddonContext } from "@modular-cli/sdk";
import type {
  InstallationPort,
  ModuleContext,
  ScaffoldPort,
  SessionPort,
} from "@modular-cli/module-api";
import type {
  FilesystemSafetyCheck,
  LockMetadata,
} from "../../adapters/outbound/filesystem/lock-file.js";
import type { ManifestInspector } from "../../adapters/outbound/inspection/manifest-inspector.js";
import type { NpmClient } from "../../adapters/outbound/registry/npm-client.js";
import type { CliHomePort } from "../../ports.js";
import type { BootResult } from "../boot/boot.flow.js";
import {
  createAddonAdmin,
  createPreparedHandleManager,
  type AddonWriteRuntime,
  type PreparedHandleManager,
} from "../addons/addon-admin.js";
import { createPolicyView } from "./policy-view.js";
import { createSettingsAdmin } from "./settings-view.js";

export interface ModuleContextRuntime {
  readonly ownerId: string;
  readonly home: CliHomePort;
  readonly handleManager?: PreparedHandleManager;
  readonly hostSdkVersion?: string;
  readonly now?: () => string;
  readonly lockMetadata?: (command: string) => LockMetadata;
  readonly getNpm?: () => Promise<NpmClient>;
  readonly npmCommand?: { readonly node: string; readonly cli: string };
  readonly getInspector?: () => Promise<ManifestInspector>;
  readonly signal?: AbortSignal;
  readonly filesystemSafe?: FilesystemSafetyCheck;
  readonly scaffold?: ScaffoldPort;
  readonly writeStderr?: (text: string) => void;
}

const lazyDefaultNpm = async (command?: {
  readonly node: string;
  readonly cli: string;
}): Promise<NpmClient> => {
  const mod = await import("../../adapters/outbound/registry/npm-client.js");
  return command === undefined
    ? mod.createNpmClient()
    : mod.createNpmClient({ npmBin: command.node, npmArgs: [command.cli] });
};

const lazyDefaultInspector = async (): Promise<ManifestInspector> => {
  const mod = await import("../../adapters/outbound/inspection/manifest-inspector.js");
  return mod.createManifestInspector();
};

const lazyDefaultScaffold: ScaffoldPort = {
  writeProject: (dir, files) =>
    new ResultAsync(
      import("../../adapters/outbound/filesystem/scaffold-writer.js").then((mod) =>
        mod.writeScaffoldProject(dir, files),
      ),
    ),
};

/** The module context: the addon context plus the administration and scaffold ports (REQ-MOD-01/05). */
export const buildModuleContext = (
  base: AddonContext,
  moduleId: string,
  boot: BootResult,
  runtime?: ModuleContextRuntime,
): ModuleContext => {
  const sources = [...boot.sources, ...boot.installedViews];
  const now = runtime?.now ?? (() => "1970-01-01T00:00:00.000Z");
  const lockMetadata =
    runtime?.lockMetadata ??
    ((command: string): LockMetadata => ({
      pid: 0,
      hostname: "host",
      startedAt: now(),
      command,
    }));

  const manager = runtime?.handleManager ?? createPreparedHandleManager();
  let sessionPromise: Promise<SessionPort> | undefined;
  const session = (): Promise<SessionPort> =>
    (sessionPromise ??=
      runtime === undefined
        ? Promise.resolve({
            login: () =>
              new ResultAsync(
                Promise.resolve(err(cliError.internal("NOT_IMPLEMENTED", "Sessão indisponível."))),
              ),
            logout: () =>
              new ResultAsync(
                Promise.resolve(err(cliError.internal("NOT_IMPLEMENTED", "Sessão indisponível."))),
              ),
            status: () =>
              new ResultAsync(
                Promise.resolve(err(cliError.internal("NOT_IMPLEMENTED", "Sessão indisponível."))),
              ),
          })
        : import("../../adapters/outbound/session-port.js").then(({ createSessionPort }) =>
            createSessionPort({
              root: runtime.home.paths.root,
              identity: boot.policy.identity,
              signal: runtime.signal ?? new AbortController().signal,
              writeStderr: runtime.writeStderr ?? (() => {}),
              ...(runtime.lockMetadata === undefined ? {} : { lockMetadata: runtime.lockMetadata }),
            }),
          ));
  const writeRuntime: AddonWriteRuntime | undefined =
    runtime === undefined
      ? undefined
      : {
          home: runtime.home,
          policy: boot.policy,
          cliVersion: boot.cliVersion,
          hostSdkVersion: runtime.hostSdkVersion ?? boot.cliVersion,
          now,
          lockMetadata,
          getNpm: runtime.getNpm ?? (() => lazyDefaultNpm(runtime.npmCommand)),
          getInspector: runtime.getInspector ?? lazyDefaultInspector,
          ...(runtime.signal === undefined ? {} : { signal: runtime.signal }),
          ...(runtime.filesystemSafe === undefined
            ? {}
            : { filesystemSafe: runtime.filesystemSafe }),
        };

  let installationPromise: Promise<InstallationPort> | undefined;
  const installation = (): Promise<InstallationPort> =>
    (installationPromise ??= import("../../adapters/outbound/installation-port.js").then(
      ({ createInstallationPort }) =>
        createInstallationPort({
          home: runtime?.home.paths.root ?? "",
          getNpm: runtime?.getNpm ?? (() => lazyDefaultNpm(runtime?.npmCommand)),
          lockMetadata,
          ...(runtime?.signal === undefined ? {} : { signal: runtime.signal }),
          ...(runtime?.filesystemSafe === undefined
            ? {}
            : { filesystemSafe: runtime.filesystemSafe }),
        }),
    ));

  return {
    ...base,
    moduleId,
    installation: {
      update: (request) => new ResultAsync(installation().then((port) => port.update(request))),
      rollback: () => new ResultAsync(installation().then((port) => port.rollback())),
      status: () => new ResultAsync(installation().then((port) => port.status())),
      uninstall: (request) =>
        new ResultAsync(installation().then((port) => port.uninstall(request))),
    },
    hostSdkVersion: runtime?.hostSdkVersion ?? boot.cliVersion,
    addons: createAddonAdmin(
      boot.installedViews,
      writeRuntime === undefined ? undefined : { ownerId: runtime!.ownerId, manager, writeRuntime },
    ),
    settings: createSettingsAdmin({
      configPath: boot.paths.configFile,
      ...(boot.rawConfigText === undefined ? {} : { rawConfigText: boot.rawConfigText }),
      settings: boot.settings,
      addonSections: boot.addonSections,
      secrets: boot.secrets,
      sources,
      ...(runtime === undefined
        ? {}
        : {
            home: runtime.home,
            now,
            lockMetadata,
            ...(runtime.filesystemSafe === undefined
              ? {}
              : { filesystemSafe: runtime.filesystemSafe }),
          }),
    }),
    policy: createPolicyView(boot.policy),
    scaffold: runtime?.scaffold ?? lazyDefaultScaffold,
    session: {
      login: () => new ResultAsync(session().then((port) => port.login())),
      logout: () => new ResultAsync(session().then((port) => port.logout())),
      status: () => new ResultAsync(session().then((port) => port.status())),
    },
  };
};
