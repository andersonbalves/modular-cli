import { basename, join } from "node:path";
import {
  ResultAsync,
  err,
  ok,
  validateManifest,
  type CliError,
  type Result,
} from "@modular-cli/sdk";
import { toManifestData, type ManifestData } from "../../domain/discovery/cache-entry.js";
import { buildCommandTree, type CommandNode } from "../../domain/discovery/command-tree.js";
import { reconcileInstalled } from "../../domain/discovery/reconcile-installed.js";
import { buildSources, type CommandSource, type DevAddon } from "../../domain/discovery/source.js";
import { engineErrors } from "../../domain/errors/engine-errors.js";
import type { HomePaths } from "../../domain/home/cli-home-layout.js";
import {
  decodeConfig,
  type AddonSections,
  type CliSettings,
} from "../../domain/home/decode-config.js";
import { checkSecretsMode, decodeSecrets, type Secrets } from "../../domain/home/decode-secrets.js";
import { decodeState, type AddonStateEntry } from "../../domain/home/decode-state.js";
import { warning, type HostWarning } from "../../domain/home/warnings.js";
import type { Policy } from "../../domain/policy/policy.js";
import { validatePolicy } from "../../domain/policy/validate-policy.js";
import type {
  AddonHomePort,
  CliHomePort,
  ManifestImporterPort,
  PolicySourcePort,
} from "../../ports.js";
import { checkAddonSdkCompatibility } from "./check-addon-sdk.js";
import { refreshManifestCache } from "./refresh-manifest-cache.js";

export interface BootDeps {
  readonly policySource: PolicySourcePort;
  readonly home: CliHomePort;
  readonly addonHome: AddonHomePort;
  readonly importer: ManifestImporterPort;
  /** Manifest data of modules and built-in addons, generated at build time. */
  readonly builtinManifests: Readonly<Record<string, ManifestData>>;
}

export interface BootInput {
  readonly cliVersion: string;
  /** Version of `@modular-cli/sdk` the host was built with (addon compatibility, REQ-UPD-05). */
  readonly sdkVersion: string;
  readonly platform: string;
  /** Absolute directories from `MODULAR_CLI_DEV_ADDONS`. */
  readonly devDirectories: readonly string[];
  /** `MODULAR_CLI_REBUILD_CACHE=1`. */
  readonly rebuildCache: boolean;
}

/** Everything stage 1 knows; no addon code has run for installed addons that were not stale. */
export interface BootResult {
  readonly cliVersion: string;
  readonly policy: Policy;
  readonly paths: HomePaths;
  readonly rawConfigText?: string;
  readonly settings: CliSettings;
  readonly addonSections: AddonSections;
  readonly secrets: Secrets;
  readonly state: Readonly<Record<string, AddonStateEntry>>;
  readonly sources: readonly CommandSource[];
  readonly installedViews: readonly CommandSource[];
  readonly tree: readonly CommandNode[];
  readonly warnings: readonly HostWarning[];
}

/** Reads a CLI home file; an unreadable file is a warning and counts as absent. */
const readTolerant = async (
  home: CliHomePort,
  path: string,
  warnings: HostWarning[],
): Promise<string | undefined> => {
  const read = await home.readText(path);
  if (read.isOk()) return read.value;
  warnings.push(warning("FILE_UNREADABLE", `Não foi possível ler ${path}; usando os padrões.`));
  return undefined;
};

const loadDevAddon = async (
  importer: ManifestImporterPort,
  directory: string,
): Promise<DevAddon> => {
  const packageName = basename(directory);
  const imported = await importer.importManifest({ packageName, directory });
  const outcome = imported
    .andThen((raw) => validateManifest(raw).map((manifest) => ({ manifest, raw })))
    .match(
      ({ manifest, raw }) => ({ manifest: toManifestData(manifest, raw) }),
      (error: CliError) => ({ errorCode: error.code }),
    );
  return { directory, packageName, outcome };
};

const run = async (deps: BootDeps, input: BootInput): Promise<Result<BootResult, CliError>> => {
  const { home } = deps;
  const { paths } = home;

  const policyResult = deps.policySource.load().andThen((raw) => validatePolicy(raw));
  if (policyResult.isErr()) return err(policyResult.error);
  const policy = policyResult.value;

  const ensured = await home.ensure();
  if (ensured.isErr()) return err(ensured.error);
  const warnings: HostWarning[] = [...ensured.value];

  const [configText, stateText, secretsText, cacheText, secretsMode, snapshot, journalText] =
    await Promise.all([
      readTolerant(home, paths.configFile, warnings),
      readTolerant(home, paths.addonsStateFile, warnings),
      readTolerant(home, paths.secretsFile, warnings),
      readTolerant(home, paths.manifestCache, warnings),
      home.fileMode(paths.secretsFile),
      deps.addonHome.read(),
      home.readText(join(paths.locksDir, "addons.journal")).match(
        (text) => text,
        () => undefined,
      ),
    ]);

  const journalPending = journalText !== undefined;
  if (journalPending) {
    warnings.push(
      warning(
        "JOURNAL_PENDING_RECOVERY",
        "Uma operação anterior de addons foi interrompida; execute uma operação de escrita (ex.: addon rollback ou addon install) para recuperar o estado.",
      ),
    );
  }

  const config = decodeConfig(configText, paths.configFile);
  const state = decodeState(stateText, paths.addonsStateFile);
  const secrets = decodeSecrets(secretsText, paths.secretsFile);
  warnings.push(...config.warnings, ...state.warnings, ...secrets.warnings);
  if (secretsMode.isOk() && secretsMode.value !== undefined) {
    const modeWarning = checkSecretsMode(secretsMode.value, paths.secretsFile, input.platform);
    if (modeWarning !== undefined) warnings.push(modeWarning);
  }

  if (snapshot.isErr()) {
    warnings.push(
      warning(
        "ADDON_HOME_UNREADABLE",
        "Não foi possível ler o addon home; nenhum addon instalado.",
      ),
    );
  }
  const packages = !journalPending && snapshot.isOk() ? snapshot.value.packages : [];
  if (snapshot.isOk()) warnings.push(...snapshot.value.warnings);

  const effectiveStateEntries = journalPending
    ? Object.fromEntries(
        Object.entries(state.entries).map(([pkg, entry]) => [
          pkg,
          { ...entry, grants: { env: [], spawn: [] } },
        ]),
      )
    : state.entries;

  const reconciled = reconcileInstalled(packages, effectiveStateEntries);
  warnings.push(...reconciled.warnings);
  if (!journalPending) {
    warnings.push(
      ...(await checkAddonSdkCompatibility(home, {
        installed: packages,
        cliVersion: input.cliVersion,
        sdkVersion: input.sdkVersion,
        markerPath: paths.cliVersionMarker,
      })),
    );
  }

  const cache = journalPending
    ? { entries: {}, warnings: [] }
    : (
        await refreshManifestCache(
          { importer: deps.importer, home },
          {
            installed: packages,
            cacheText,
            cliVersion: input.cliVersion,
            force: input.rebuildCache,
          },
        )
      ).match(
        (value) => value,
        () => ({ entries: {}, warnings: [] }),
      );
  warnings.push(...cache.warnings);

  const devAddons =
    policy.allowCommunityAddons && input.devDirectories.length > 0
      ? await Promise.all(
          input.devDirectories.map((directory) => loadDevAddon(deps.importer, directory)),
        )
      : [];

  const sources = buildSources({
    policy,
    builtinManifests: deps.builtinManifests,
    installed: reconciled.installed,
    cacheEntries: cache.entries,
    devAddons,
    devRequested: input.devDirectories.length > 0,
  });
  warnings.push(...sources.warnings);

  const tree = buildCommandTree(sources.sources);
  warnings.push(...tree.warnings);

  return ok({
    cliVersion: input.cliVersion,
    policy,
    paths,
    ...(configText === undefined ? {} : { rawConfigText: configText }),
    settings: config.settings,
    addonSections: config.addonSections,
    secrets: secrets.secrets,
    state: state.entries,
    sources: sources.sources,
    installedViews: sources.installedViews,
    tree: tree.root,
    warnings,
  });
};

/** Stage 1 of the boot (design D2): everything the CLI needs to expose its command tree. */
export const boot = (deps: BootDeps, input: BootInput): ResultAsync<BootResult, CliError> =>
  new ResultAsync(run(deps, input).catch((cause: unknown) => err(engineErrors.hostFailure(cause))));
