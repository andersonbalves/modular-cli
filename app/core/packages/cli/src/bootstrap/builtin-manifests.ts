import {
  engineErrors,
  toManifestData,
  validateSourceManifest,
  type ManifestData,
  type Policy,
} from "@modular-cli/engine";
import { type CliError, type Result, ResultAsync } from "@modular-cli/sdk";

/** Packages that ship inside the CLI release and never need a runtime cache entry (design D2). */
export const releasePackages = (policy: Policy): readonly string[] => [
  ...policy.modules.map((module) => module.packageName),
  ...policy.catalog.filter((entry) => entry.builtin).map((entry) => entry.packageName),
];

/**
 * Imports every release package, validates its manifest with the SDK and keeps the data part.
 * Runs at build time (`scripts/generate-builtin-manifests.ts`), never at boot.
 */
export const generateBuiltinManifests = (
  policy: Policy,
  importModule: (packageName: string) => Promise<unknown>,
): ResultAsync<Record<string, ManifestData>, CliError> => {
  const moduleNames = new Set(policy.modules.map((m) => m.packageName));
  return ResultAsync.combine(
    releasePackages(policy).map((packageName) =>
      ResultAsync.fromPromise(importModule(packageName), (cause) =>
        engineErrors.addonLoadFailed(packageName, cause),
      )
        .andThen((loaded): Result<ManifestData, CliError> => {
          const raw = (loaded as { default?: unknown }).default;
          return validateSourceManifest(raw, moduleNames.has(packageName)).map((m) =>
            toManifestData(m, raw),
          );
        })
        .map((data) => [packageName, data] as const),
    ),
  ).map((entries) => Object.fromEntries(entries));
};
