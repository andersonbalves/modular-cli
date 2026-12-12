import { ResultAsync, type AddonContext } from "@modular-cli/sdk";
import type { ModuleContext, ScaffoldPort } from "@modular-cli/module-api";
import type { FilesystemSafetyCheck, LockMetadata } from "../../adapters/outbound/lock-file.js";
import type { ManifestInspector } from "../../adapters/outbound/manifest-inspector.js";
import type { NpmClient } from "../../adapters/outbound/npm-client.js";
import type { CliHomePort } from "../../ports.js";
import type { BootResult } from "../boot/boot.flow.js";
import {
  createAddonAdmin,
  createPreparedHandleManager,
  type AddonWriteRuntime,
  type PreparedHandleManager,
} from "./list-addons.js";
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
  readonly getInspector?: () => Promise<ManifestInspector>;
  readonly signal?: AbortSignal;
  readonly filesystemSafe?: FilesystemSafetyCheck;
  readonly scaffold?: ScaffoldPort;
}

const lazyDefaultNpm = async (): Promise<NpmClient> => {
  const mod = await import("../../adapters/outbound/npm-client.js");
  return mod.createNpmClient();
};

const lazyDefaultInspector = async (): Promise<ManifestInspector> => {
  const mod = await import("../../adapters/outbound/manifest-inspector.js");
  return mod.createManifestInspector();
};

const lazyDefaultScaffold: ScaffoldPort = {
  writeProject: (dir, files) =>
    new ResultAsync(
      import("../../adapters/outbound/scaffold-writer.js").then((mod) =>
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
          getNpm: runtime.getNpm ?? lazyDefaultNpm,
          getInspector: runtime.getInspector ?? lazyDefaultInspector,
          ...(runtime.signal === undefined ? {} : { signal: runtime.signal }),
          ...(runtime.filesystemSafe === undefined
            ? {}
            : { filesystemSafe: runtime.filesystemSafe }),
        };

  return {
    ...base,
    moduleId,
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
  };
};
