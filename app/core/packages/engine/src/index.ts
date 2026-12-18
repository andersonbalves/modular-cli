// Public entry of @modular-cli/engine (consumed only by @modular-cli/cli).
export { createEngine, type Engine, type EngineDeps } from "./create-engine.js";

// Flows and their data
export type { BootInput, BootResult } from "./application/boot/boot.flow.js";
export type { HostQueryInput } from "./application/diagnostics/query/diagnostics-query.flow.js";
export type {
  HostContext,
  RunCommandInput,
  RunOutcome,
} from "./application/run-command/run-command.flow.js";

export { takeLock } from "./adapters/outbound/filesystem/lock-file.js";
export {
  configurePath,
  readProfileFile,
  writeProfileFile,
} from "./adapters/outbound/self/path-integration.js";
export { renderProfileBlock, windowsPathCommand } from "./domain/self/profile-block.js";
export { renderPosixShim, renderWindowsShim } from "./domain/self/shims.js";

// Domain data the shell renders
export type {
  CacheEntry,
  CacheKey,
  CommandData,
  ManifestCache,
  ManifestData,
} from "./domain/discovery/cache-entry.js";
export { decodeBuiltinManifests, toManifestData } from "./domain/discovery/cache-entry.js";
export { validateSourceManifest } from "./domain/discovery/validate-source-manifest.js";
export { findNode, type BoundCommand, type CommandNode } from "./domain/discovery/command-tree.js";
export { parseDevDirectories } from "./domain/discovery/dev-directories.js";
export type { CommandSource, SourceKind } from "./domain/discovery/source.js";
export { SHARED_PACKAGES } from "./domain/discovery/shared-packages.js";
export { engineErrors } from "./domain/errors/engine-errors.js";
export { homePathsOf, resolveHomePaths, resolveHomeRoot } from "./domain/home/cli-home-layout.js";
export type { CliSettings } from "./domain/home/decode-config.js";
export type { HostWarning } from "./domain/home/warnings.js";
export type { CatalogEntry, Policy, PolicyModule } from "./domain/policy/policy.js";
export { validatePolicy } from "./domain/policy/validate-policy.js";

// Ports and the adapters the shell wires
export {
  createDeferredProviders,
  type DeferredProviderOptions,
} from "./bootstrap/deferred-providers.js";
export type {
  AdapterProviders,
  AddonHomePort,
  AddonHomeSnapshot,
  CliHomePort,
  ClockPort,
  HomePaths,
  IdsPort,
  ImportTarget,
  ManifestImporterPort,
  PolicySourcePort,
  TuiPort,
  UiHostPort,
  UiSession,
  UiSessionRequest,
  TuiRunRequest,
} from "./ports.js";
export { createAddonHomeReader } from "./adapters/outbound/filesystem/addon-home-reader.js";
export { createFsCliHome } from "./adapters/outbound/filesystem/fs-cli-home.js";
export { createFsOutbox } from "./adapters/outbound/telemetry/outbox-fs.js";
export { createWorkerSpawner } from "./adapters/outbound/telemetry/telemetry-worker-spawn.js";
export type { FlushResult } from "./application/telemetry/flush-telemetry.flow.js";
export { createManifestImporter } from "./adapters/outbound/inspection/manifest-importer.js";
export { createRecorder, type Recorder } from "./adapters/outbound/telemetry/recorder.js";
export {
  installSharedInstanceHooks,
  type SharedInstanceOptions,
} from "./adapters/outbound/shared-instance-hooks.js";
