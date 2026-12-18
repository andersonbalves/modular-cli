/**
 * Read-only host queries (REQ-DIAG-01, REQ-DIAG-02). Flow: `diagnostics-query.flow.mmd`. Never boots: no directory
 * creation, recovery, cache refresh, import, telemetry or network.
 */
import { join } from "node:path";
import {
  cliError,
  err,
  ok,
  ResultAsync,
  type Block,
  type CliError,
  type HeadlessOutput,
  type JsonValue,
  type Result,
} from "@modular-cli/sdk";
import type { HostQuery } from "@modular-cli/module-api";
import type { ManifestData } from "../../../domain/discovery/cache-entry.js";
import { generationOfPointer } from "../../../domain/discovery/read-installed.js";
import { buildCatalog, findCommand } from "../../../domain/diagnostics/catalog.js";
import { projectHealth } from "../../../domain/diagnostics/health.js";
import { envRegistriesOf, globalNpmrcPath } from "../../../domain/diagnostics/registry-config.js";
import { renderCatalog, renderCommand, renderHealth } from "../../../domain/diagnostics/render.js";
import type { DiagnosticSnapshot } from "../../../domain/diagnostics/snapshot.js";
import { validatePolicy } from "../../../domain/policy/validate-policy.js";
import type { CliHomePort, PolicySourcePort } from "../../../ports.js";

export interface HostQueryDeps {
  readonly policySource: PolicySourcePort;
  readonly home: CliHomePort;
  readonly builtinManifests: Readonly<Record<string, ManifestData>>;
  readonly hostEnv: Readonly<Record<string, string | undefined>>;
  /** The user's home directory, where npm keeps `.npmrc`. */
  readonly homeDir: string;
  /** The Node.js that runs npm; its location sets npm's default global prefix. */
  readonly nodePath: string;
  readonly runtimeFacts: {
    readonly sdkVersion: string;
    readonly nodeVersion: string;
    readonly platform: string;
  };
}

export interface HostQueryInput {
  readonly query: HostQuery;
  readonly cliVersion: string;
}

const inspectionFailed = (cause: unknown): CliError =>
  cliError.internal("UNEXPECTED_FAILURE", "Falha no diagnóstico.", {
    hint: "Verifique as permissões do diretório da CLI e tente novamente.",
    cause,
  });

/** A read failure ends the inspection; an absent file is just `undefined`. */
const read = async (home: CliHomePort, path: string): Promise<string | undefined> => {
  const text = await home.readText(path);
  if (text.isErr()) throw text.error;
  return text.value;
};

const takeSnapshot = async (
  deps: HostQueryDeps,
  cliVersion: string,
): Promise<DiagnosticSnapshot> => {
  const { home, hostEnv } = deps;
  const { paths } = home;
  const journalPath = join(paths.locksDir, "addons.journal");
  const moving = () => Promise.all([read(home, paths.currentPointer), read(home, journalPath)]);

  const rootMode = await home.fileMode(paths.root);
  if (rootMode.isErr()) throw rootMode.error;
  const [pointer, journal] = await moving();
  const generation = generationOfPointer(pointer);
  const directory = generation === undefined ? undefined : join(paths.generationsDir, generation);
  const inGeneration = (file: string) =>
    directory === undefined ? Promise.resolve(undefined) : read(home, join(directory, file));

  const userConfig =
    hostEnv["NPM_CONFIG_USERCONFIG"] ??
    hostEnv["npm_config_userconfig"] ??
    join(deps.homeDir, ".npmrc");
  const [config, state, cache, packageJson, lockfile, npmrc] = await Promise.all([
    read(home, paths.configFile),
    read(home, paths.addonsStateFile),
    read(home, paths.manifestCache),
    inGeneration("package.json"),
    inGeneration("package-lock.json"),
    read(home, userConfig),
  ]);
  const npmEnvironment = {
    env: hostEnv,
    nodePath: deps.nodePath,
    platform: deps.runtimeFacts.platform,
  };
  // A system file the user may not be able to read: npm goes on without it, and so does this.
  const globalNpmrc = await home
    .readText(globalNpmrcPath(npmEnvironment, npmrc))
    .unwrapOr(undefined);
  const [pointerAfter, journalAfter] = await moving();

  return {
    runtime: { cliVersion, ...deps.runtimeFacts },
    homePath: paths.root,
    homeExists: rootMode.value !== undefined,
    nodeModulesDir: join(directory ?? paths.generationsDir, "node_modules"),
    changed: pointer !== pointerAfter || journal !== journalAfter,
    envRegistries: envRegistriesOf(hostEnv),
    globalNpmrc,
    npmrc,
    files: { config, state, pointer, packageJson, lockfile, cache, journal },
  };
};

const output = (data: unknown, blocks: readonly Block[]): HeadlessOutput => ({
  data: data as JsonValue,
  blocks,
});

const project = (
  deps: HostQueryDeps,
  query: HostQuery,
  snapshot: DiagnosticSnapshot,
): Result<HeadlessOutput, CliError> => {
  if (query.kind === "doctor") {
    const checks = projectHealth(snapshot);
    return ok(output({ checks }, renderHealth(checks)));
  }
  return deps.policySource
    .load()
    .andThen(validatePolicy)
    .andThen((policy): Result<HeadlessOutput, CliError> => {
      const catalog = buildCatalog({
        policy,
        builtinManifests: deps.builtinManifests,
        snapshot,
        devRequested: (deps.hostEnv["MODULAR_CLI_DEV_ADDONS"] ?? "").trim() !== "",
      });
      if (query.kind === "commands") return ok(output(catalog, renderCatalog(catalog)));
      const command = findCommand(catalog, query.path);
      if (command === undefined) {
        return err(
          cliError.notFound("COMMAND_NOT_FOUND", "Comando não encontrado.", {
            hint: "Execute modular-cli self commands.",
          }),
        );
      }
      const { catalogVersion, partial } = catalog;
      return ok(output({ catalogVersion, partial, command }, renderCommand(command, catalog)));
    });
};

export const hostQuery = (
  deps: HostQueryDeps,
  input: HostQueryInput,
): ResultAsync<HeadlessOutput, CliError> =>
  new ResultAsync(
    takeSnapshot(deps, input.cliVersion).then(
      (snapshot) => project(deps, input.query, snapshot),
      (cause: unknown) => err(inspectionFailed(cause)),
    ),
  );
