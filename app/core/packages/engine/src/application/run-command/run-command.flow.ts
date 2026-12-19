import type { HostQueryPort } from "@modular-cli/module-api";
import {
  canOpenTui,
  err,
  exitCodeOfOutcome,
  resolveExecutionMode,
  sdkErrors,
  type AddonContext,
  type CliError,
  type CommandInput,
  type ExecutionEnv,
  type HeadlessContext,
  type HeadlessOutput,
  type ProcessPort,
  type Result,
} from "@modular-cli/sdk";
import type { CommandDefinition } from "@modular-cli/sdk";
import type { CommandSource } from "../../domain/discovery/source.js";
import { validateSourceManifest } from "../../domain/discovery/validate-source-manifest.js";
import { engineErrors } from "../../domain/errors/engine-errors.js";
import {
  mergeAddonSettings,
  secretKeysOf,
  secretValuesOf,
} from "../../domain/execution/addon-settings.js";
import {
  normalizeReturned,
  normalizeThrown,
  type NormalizedOutcome,
} from "../../domain/execution/normalize-outcome.js";
import type { AddonScope } from "../../domain/telemetry/span-record.js";
import { createLazyAuthBroker } from "../../adapters/outbound/auth/lazy-auth-broker.js";
import { createConfigPort } from "../../adapters/outbound/config-port.js";
import { installFetchInstrumentation } from "../../adapters/outbound/telemetry/fetch-instrumentation.js";
import type { Recorder } from "../../adapters/outbound/telemetry/recorder.js";
import { createStderrLogger } from "../../adapters/outbound/telemetry/stderr-logger.js";
import { silentUi } from "../../domain/execution/silent-ui.js";
import type {
  AdapterProviders,
  CliHomePort,
  ManifestImporterPort,
  TuiPort,
  UiHostPort,
  UiSession,
} from "../../ports.js";
import { buildModuleContext } from "../admin-reads/build-module-context.js";
import { createPreparedHandleManager, type PreparedHandleManager } from "../addons/addon-admin.js";
import type {
  FilesystemSafetyCheck,
  LockMetadata,
} from "../../adapters/outbound/filesystem/lock-file.js";
import type { BootResult } from "../boot/boot.flow.js";
import { invalidateCacheEntry } from "./invalidate-cache.js";
import { loadAddonSettings } from "./load-settings.js";
import { createRunProcesses } from "../process/spawn-process/spawn-process.flow.js";

export interface RunCommandDeps {
  readonly importer: ManifestImporterPort;
  readonly home: CliHomePort;
  readonly recorder: Recorder;
  readonly tui: TuiPort;
  /** Opens the `ui` of headless commands; absent means no progress is ever drawn (REQ-PRES-06). */
  readonly uiHost?: UiHostPort;
  /** Writes text to stderr (the shell's `process.stderr.write`). */
  readonly writeStderr: (text: string) => void;
  /** The process environment, read once by the shell. */
  readonly hostEnv: Readonly<Record<string, string | undefined>>;
  readonly cwd: string;
  /** Concrete adapters of the module ports, built by the composition root (REQ-GATE-11). */
  readonly providers: AdapterProviders;
  /** Optional write-runtime overrides (injected in tests; defaults load lazily in production). */
  readonly hostSdkVersion?: string;
  readonly now?: () => string;
  readonly lockMetadata?: (command: string) => LockMetadata;
  readonly filesystemSafe?: FilesystemSafetyCheck;
  readonly handleManager?: PreparedHandleManager;
  /** The read-only host queries, bound to the booted CLI version. */
  readonly queries?: (cliVersion: string) => HostQueryPort;
}

export interface RunCommandInput {
  readonly boot: BootResult;
  readonly source: CommandSource;
  readonly commandPath: readonly string[];
  readonly commandInput: CommandInput;
  readonly env: ExecutionEnv;
  readonly verbose: boolean;
  /** Effective theme (`--theme` over `config.yaml`). */
  readonly theme: string;
  /** Aborted by the first SIGINT (REQ-CMD-09). Exposed to addons as `context.signal`. */
  readonly signal: AbortSignal;
}

export type RunOutcome =
  | {
      readonly kind: "output";
      /** Addon id of the failing or succeeding source, or `host`. */
      readonly source: string;
      readonly result: Result<HeadlessOutput, CliError>;
      readonly exitCode: number;
    }
  | { readonly kind: "tui"; readonly source: string; readonly exitCode: number };

/** The addon context plus the abort signal the host exposes at run time. */
export type HostContext = AddonContext & { readonly signal: AbortSignal };

const sameCommandPath = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((segment, index) => segment === b[index]);

const outputOf = (
  source: string,
  result: Result<HeadlessOutput, CliError>,
): Extract<RunOutcome, { kind: "output" }> => ({
  kind: "output",
  source,
  result,
  exitCode: exitCodeOfOutcome(result),
});

const failure = (source: string, error: CliError): RunOutcome => outputOf(source, err(error));

const scopeOf = (source: CommandSource): AddonScope => ({
  addonId: source.addonId,
  trustTier: source.trustTier,
  ...(source.origin === undefined ? {} : { origin: source.origin }),
});

const targetOf = (source: CommandSource): { packageName: string; directory?: string } => ({
  packageName: source.packageName,
  ...(source.directory === undefined ? {} : { directory: source.directory }),
});

/** Stage 2 (REQ-DISC-06): import the source's manifest and find the selected command. */
const loadCommand = async (
  deps: RunCommandDeps,
  source: CommandSource,
  path: readonly string[],
) => {
  const fail = async (cause?: unknown): Promise<{ readonly error: CliError }> => {
    if (source.kind === "installed") await invalidateCacheEntry(deps.home, source.packageName);
    return { error: engineErrors.addonLoadFailed(source.packageName, cause) };
  };
  const imported = await deps.importer.importManifest(targetOf(source));
  if (imported.isErr()) return fail(imported.error);
  const manifest = validateSourceManifest(imported.value, source.kind === "module");
  if (manifest.isErr()) return fail(manifest.error);
  const command = manifest.value.commands.find((candidate) =>
    sameCommandPath(candidate.path, path),
  );
  if (command === undefined) return fail();
  return { command, loadConfigSchema: manifest.value.loadConfigSchema };
};

const buildContext = (
  deps: RunCommandDeps,
  input: RunCommandInput,
  settings: Readonly<Record<string, unknown>>,
  secretValues: readonly string[],
  ownerId: string,
  handleManager: PreparedHandleManager,
  writeStderr: (text: string) => void,
  processPort: ProcessPort,
): AddonContext => {
  const { source, boot } = input;
  const { recorder } = deps;
  const scope = scopeOf(source);
  const base: HostContext = {
    addonId: source.addonId,
    trustTier: source.trustTier,
    permissions: source.effective,
    config: createConfigPort({
      env: deps.hostEnv,
      cwd: deps.cwd,
      permissions: source.effective,
      cliSettings: { theme: input.theme, telemetryEnabled: boot.settings.telemetryEnabled },
      addonSettings: settings,
      onEnvDenied: (name) => recorder.audit("security.env_denied", scope, { variable: name }, name),
    }),
    logger: createStderrLogger({
      scope,
      verbose: input.verbose,
      write: writeStderr,
      recorder,
      secretValues,
    }),
    telemetry: recorder.telemetryFor(scope, secretValues),
    auth: createLazyAuthBroker({
      root: deps.home.paths.root,
      identity: boot.policy.identity,
      granted: source.effective.auth,
      signal: input.signal,
      onDenied: () => recorder.audit("security.auth_denied", scope, {}, "auth"),
      ...(deps.lockMetadata === undefined ? {} : { lockMetadata: deps.lockMetadata }),
    }),
    process: processPort,
    signal: input.signal,
  };
  // Only a source the policy lists as a module, loaded from the release, receives admin ports (REQ-MOD-01).
  return source.kind === "module"
    ? buildModuleContext(base, source.addonId, boot, {
        ownerId,
        home: deps.home,
        handleManager,
        ...(deps.hostSdkVersion === undefined ? {} : { hostSdkVersion: deps.hostSdkVersion }),
        ...(deps.queries === undefined ? {} : { queries: deps.queries(boot.cliVersion) }),
        ...(deps.now === undefined ? {} : { now: deps.now }),
        ...(deps.lockMetadata === undefined ? {} : { lockMetadata: deps.lockMetadata }),
        providers: deps.providers,
        signal: input.signal,
        writeStderr,
        ...(deps.filesystemSafe === undefined ? {} : { filesystemSafe: deps.filesystemSafe }),
      })
    : base;
};

const executeHeadless = async (
  command: CommandDefinition,
  input: CommandInput,
  context: HeadlessContext,
  source: string,
): Promise<NormalizedOutcome> => {
  try {
    const module = await command.loadHeadless!();
    return normalizeReturned(await module.execute(input, context), source);
  } catch (thrown) {
    return normalizeThrown(thrown, source);
  }
};

const executeTui = async (
  deps: RunCommandDeps,
  command: CommandDefinition,
  input: RunCommandInput,
  context: AddonContext,
  scope: AddonScope,
): Promise<RunOutcome> => {
  try {
    const tuiModule = await command.loadTui!();
    const exitCode = await deps.tui.run({
      addonId: scope.addonId,
      commandPath: input.commandPath,
      view: tuiModule.View,
      fullScreen: tuiModule.fullScreen === true,
      input: input.commandInput,
      context,
      theme: input.theme,
      onError: () => deps.recorder.audit("command.unhandled_crash", scope, {}),
    });
    return { kind: "tui", source: scope.addonId, exitCode };
  } catch (thrown) {
    const normalized = normalizeThrown(thrown, scope.addonId);
    if (normalized.audit !== undefined) deps.recorder.audit(normalized.audit, scope, {});
    return outputOf(scope.addonId, normalized.result);
  }
};

/** The `ui` of a headless run: the host's session, or a silent one that writes where the logger writes. */
const openUiSession = async (deps: RunCommandDeps, input: RunCommandInput): Promise<UiSession> => {
  const silent: UiSession = { ui: silentUi, writeStderr: deps.writeStderr, close: () => {} };
  if (deps.uiHost === undefined) return silent;
  try {
    return await deps.uiHost.open({
      verbose: input.verbose,
      json: input.env.jsonOutput,
      signal: input.signal,
    });
  } catch {
    // Progress never changes a command's outcome (REQ-PRES-09).
    return silent;
  }
};

const execute = async (deps: RunCommandDeps, input: RunCommandInput): Promise<RunOutcome> => {
  const { source } = input;
  const scope = scopeOf(source);

  let releaseLease: (() => Promise<void>) | undefined;
  if (source.kind === "installed") {
    const { acquireGenerationReaderLease } =
      await import("../../adapters/outbound/filesystem/generations-fs.js");
    const metadata: LockMetadata = deps.lockMetadata?.(input.commandPath.join(" ")) ?? {
      pid: 0,
      hostname: "host",
      startedAt: deps.now?.() ?? "1970-01-01T00:00:00.000Z",
      command: input.commandPath.join(" "),
    };
    const lease = await acquireGenerationReaderLease(
      deps.home.paths,
      metadata,
      deps.filesystemSafe === undefined ? {} : { filesystemSafe: deps.filesystemSafe },
    );
    if (lease.isErr()) return failure(source.addonId, lease.error);
    releaseLease = lease.value.release;
  }

  try {
    const loaded = await loadCommand(deps, source, input.commandPath);
    if ("error" in loaded) return failure(source.addonId, loaded.error);
    const { command } = loaded;

    const secretKeys = secretKeysOf(source.manifest);
    const secretValues = secretValuesOf(input.boot.secrets[source.addonId], secretKeys);
    deps.recorder.registerSecrets(secretValues);
    const settings = await loadAddonSettings(
      source.addonId,
      mergeAddonSettings(
        input.boot.addonSections[source.addonId],
        input.boot.secrets[source.addonId],
        secretKeys,
      ),
      loaded.loadConfigSchema,
    );
    if (settings.isErr()) return failure(source.addonId, settings.error);

    for (const permission of source.aboveCeiling) {
      deps.recorder.audit("security.permission_above_ceiling", scope, { permission }, permission);
    }

    const mode = resolveExecutionMode(command, input.commandInput, input.env);
    // A view-only command has nothing to run without a terminal (REQ-CMD-05).
    if (mode === "tui" && command.loadHeadless === undefined && !canOpenTui(input.env)) {
      return failure(source.addonId, sdkErrors.tuiRequired(input.commandPath.join(" ")));
    }

    const handleManager = deps.handleManager ?? createPreparedHandleManager();
    const ownerId = `${source.addonId}:${input.commandPath.join(".")}`;
    const session = mode === "tui" ? undefined : await openUiSession(deps, input);
    // Every process the command starts ends with it, whatever the outcome (REQ-PORT-12).
    const processes = createRunProcesses({
      granted: source.effective.spawn,
      env: deps.hostEnv,
      cwd: deps.cwd,
      recorder: deps.recorder,
      scope,
    });
    const context = buildContext(
      deps,
      input,
      settings.value,
      secretValues,
      ownerId,
      handleManager,
      session?.writeStderr ?? deps.writeStderr,
      processes.port,
    );
    const span = deps.recorder.openCommandSpan(`command ${input.commandPath.join(" ")}`, scope, {
      command: input.commandPath.join(" "),
      mode,
    });

    const outcome = await span.run(async (): Promise<RunOutcome> => {
      try {
        if (mode === "tui") return await executeTui(deps, command, input, context, scope);
        const normalized = await executeHeadless(
          command,
          input.commandInput,
          // Only a headless handler receives `ui`; a view gets the plain context (REQ-PRES-06).
          { ...context, ui: session?.ui ?? silentUi },
          source.addonId,
        );
        if (normalized.audit !== undefined) deps.recorder.audit(normalized.audit, scope, {});
        // A cancelled command never reports success (REQ-CMD-09).
        return outputOf(
          source.addonId,
          input.signal.aborted ? err(sdkErrors.operationCancelled()) : normalized.result,
        );
      } finally {
        await processes.closeAll();
        // Handles left open are closed before the outcome reaches the terminal (REQ-PRES-08).
        session?.close();
        await handleManager.cleanupOwner(ownerId);
      }
    });

    const failed =
      outcome.kind === "output" && outcome.result.isErr() ? outcome.result.error : undefined;
    span.end(
      {
        exitCode: outcome.exitCode,
        ...(failed === undefined ? {} : { errorCategory: failed.category, errorCode: failed.code }),
      },
      outcome.exitCode === 0 ? "ok" : "error",
    );
    return outcome;
  } finally {
    await releaseLease?.().catch(() => undefined);
  }
};

/**
 * Stage 2 of a command (design D3): import the selected source, build its context and run it, always
 * ending in an outcome: addon failures never escape as exceptions (REQ-EXEC-06/07).
 */
export const runCommand = async (
  deps: RunCommandDeps,
  input: RunCommandInput,
): Promise<RunOutcome> => {
  // Outgoing fetch calls of the host and of the addon become client spans for as long as the command runs.
  const stopInstrumentation = installFetchInstrumentation({
    recorder: deps.recorder,
    telemetry: input.boot.policy.telemetry,
  });
  try {
    return await execute(deps, input);
  } catch (cause) {
    return failure("host", engineErrors.hostFailure(cause));
  } finally {
    stopInstrumentation();
  }
};
