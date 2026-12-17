import { ResultAsync, cliError, err, type AddonContext, type CliError } from "@modular-cli/sdk";
import type {
  HostQueryPort,
  InstallationPort,
  ModuleContext,
  ScaffoldPort,
  SessionPort,
} from "@modular-cli/module-api";
import type {
  FilesystemSafetyCheck,
  LockMetadata,
} from "../../adapters/outbound/filesystem/lock-file.js";
import type { AdapterProviders, CliHomePort } from "../../ports.js";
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
  /** Concrete adapters, injected by the composition root and loaded on first use (REQ-GATE-11). */
  readonly providers: AdapterProviders;
  readonly signal?: AbortSignal;
  readonly filesystemSafe?: FilesystemSafetyCheck;
  readonly writeStderr?: (text: string) => void;
  readonly queries?: HostQueryPort;
}

const unavailable = (what: string) =>
  new ResultAsync<never, CliError>(
    Promise.resolve(
      err(cliError.internal("WRITE_RUNTIME_UNAVAILABLE", `${what} indisponível sem runtime.`)),
    ),
  );

/** Ports of a context built without a runtime (read-only callers and unit tests). */
const unavailableScaffold: ScaffoldPort = { writeProject: () => unavailable("Scaffold") };
const unavailableInstallation: InstallationPort = {
  update: () => unavailable("Instalação"),
  rollback: () => unavailable("Instalação"),
  status: () => unavailable("Instalação"),
  uninstall: () => unavailable("Instalação"),
};

const unavailableQueries: HostQueryPort = { run: () => unavailable("Diagnóstico") };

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
        : runtime.providers.session({
            root: runtime.home.paths.root,
            identity: boot.policy.identity,
            signal: runtime.signal ?? new AbortController().signal,
            writeStderr: runtime.writeStderr ?? (() => {}),
            ...(runtime.lockMetadata === undefined ? {} : { lockMetadata: runtime.lockMetadata }),
          }));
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
          getStore: () => runtime.providers.lifecycleStore(runtime.home.paths),
          getNpm: runtime.providers.npm,
          getInspector: runtime.providers.inspector,
          ...(runtime.signal === undefined ? {} : { signal: runtime.signal }),
          ...(runtime.filesystemSafe === undefined
            ? {}
            : { filesystemSafe: runtime.filesystemSafe }),
        };

  let installationPromise: Promise<InstallationPort> | undefined;
  const installation = (): Promise<InstallationPort> =>
    (installationPromise ??=
      runtime === undefined
        ? Promise.resolve(unavailableInstallation)
        : runtime.providers.installation({
            home: runtime.home.paths.root,
            getNpm: runtime.providers.npm,
            lockMetadata,
            ...(runtime.signal === undefined ? {} : { signal: runtime.signal }),
            ...(runtime.filesystemSafe === undefined
              ? {}
              : { filesystemSafe: runtime.filesystemSafe }),
          }));

  return {
    ...base,
    moduleId,
    queries: runtime?.queries ?? unavailableQueries,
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
    scaffold: runtime?.providers.scaffold ?? unavailableScaffold,
    session: {
      login: () => new ResultAsync(session().then((port) => port.login())),
      logout: () => new ResultAsync(session().then((port) => port.logout())),
      status: () => new ResultAsync(session().then((port) => port.status())),
    },
  };
};
