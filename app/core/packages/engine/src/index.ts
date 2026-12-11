// Public entry of @modular-cli/engine (consumed only by @modular-cli/cli).
export type {
  CacheEntry,
  CacheKey,
  CommandData,
  ManifestCache,
  ManifestData,
} from "./domain/discovery/cache-entry.js";
export { decodeBuiltinManifests, toManifestData } from "./domain/discovery/cache-entry.js";
export type { CatalogEntry, Policy, PolicyModule } from "./domain/policy/policy.js";
export { validatePolicy } from "./domain/policy/validate-policy.js";
export type {
  AddonHomePort,
  AddonHomeSnapshot,
  ClockPort,
  CliHomePort,
  HomePaths,
  IdsPort,
  ImportTarget,
  ManifestImporterPort,
  PolicySourcePort,
} from "./ports.js";
export { engineErrors } from "./domain/errors/engine-errors.js";
export {
  installSharedInstanceHooks,
  type SharedInstanceOptions,
} from "./adapters/outbound/shared-instance-hooks.js";
export { SHARED_PACKAGES } from "./domain/discovery/shared-packages.js";
