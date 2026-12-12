import { err, errAsync, ok, okAsync } from "@modular-cli/sdk";
import type { CliError } from "@modular-cli/sdk";
import { homePathsOf } from "../../src/domain/home/cli-home-layout.js";
import { engineErrors } from "../../src/domain/errors/engine-errors.js";
import type { InstalledPackage } from "../../src/domain/discovery/reconcile-installed.js";
import type { HostWarning } from "../../src/domain/home/warnings.js";
import type {
  AddonHomePort,
  CliHomePort,
  ImportTarget,
  ManifestImporterPort,
  PolicySourcePort,
} from "../../src/ports.js";

export const HOME = "/h";
export const paths = homePathsOf(HOME);

export interface MemoryHomeOptions {
  readonly files?: Record<string, string>;
  readonly modes?: Record<string, number>;
  readonly unreadable?: readonly string[];
  readonly ensureFails?: boolean;
  readonly writeFails?: boolean;
}

/** In-memory CLI home: a map of path to text. */
export const memoryHome = (
  options: MemoryHomeOptions = {},
): CliHomePort & { files: Record<string, string> } => {
  const files = { ...options.files };
  return {
    paths,
    files,
    ensure: () =>
      options.ensureFails === true ? errAsync(engineErrors.cliHomeUnavailable(HOME)) : okAsync([]),
    readText: (path) =>
      options.unreadable?.includes(path) === true
        ? errAsync({
            _tag: "CliError",
            category: "INTERNAL",
            code: "FILE_UNREADABLE",
            message: path,
            recoverable: false,
          } as CliError)
        : okAsync(files[path]),
    fileMode: (path) => okAsync(options.modes?.[path]),
    writeAtomic: (path, content) => {
      if (options.writeFails === true) return errAsync(engineErrors.cliHomeUnavailable(HOME));
      files[path] = content;
      return okAsync(undefined);
    },
  };
};

export const memoryAddonHome = (
  packages: readonly InstalledPackage[] = [],
  warnings: readonly HostWarning[] = [],
  fails = false,
): AddonHomePort => ({
  read: () =>
    fails ? errAsync(engineErrors.cliHomeUnavailable(HOME)) : okAsync({ packages, warnings }),
});

/** Importer backed by a map from package name or directory to its default export (or an error). */
export const memoryImporter = (
  modules: Readonly<Record<string, unknown>>,
): ManifestImporterPort & { imported: string[] } => {
  const imported: string[] = [];
  return {
    imported,
    importManifest: (target: ImportTarget) => {
      imported.push(target.directory ?? target.packageName);
      const key = target.directory ?? target.packageName;
      return key in modules
        ? okAsync(modules[key])
        : errAsync(engineErrors.addonLoadFailed(target.packageName));
    },
  };
};

export const policySource = (raw: unknown): PolicySourcePort => ({ load: () => ok(raw) });
export const failingPolicySource = (): PolicySourcePort => ({
  load: () => err(engineErrors.hostFailure()),
});

export const manifestSource = (
  id: string,
  over: Record<string, unknown> = {},
): Record<string, unknown> => ({
  id,
  name: id,
  version: "1.0.0",
  apiVersion: 1,
  description: `Addon ${id}`,
  commands: [
    {
      path: [id, "list"],
      summary: "Lista",
      loadHeadless: async () => ({ execute: () => ok({ data: null }) }),
    },
  ],
  ...over,
});

export const pkg = (name: string, over: Partial<InstalledPackage> = {}): InstalledPackage => ({
  packageName: name,
  version: "1.0.0",
  integrity: `sha512-${name}`,
  resolved: `https://registry.acme.test/${name}.tgz`,
  directory: `/g/${name}`,
  ...over,
});
