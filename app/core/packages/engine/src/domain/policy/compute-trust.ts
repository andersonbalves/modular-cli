import type { AddonOrigin } from "@modular-cli/module-api";
import type { TrustTier } from "@modular-cli/sdk";
import type { CatalogEntry, Policy, PolicyModule } from "./policy.js";

/** Everything the host knows about a package when it decides its trust. The manifest contributes nothing. */
export interface TrustInput {
  readonly packageName: string;
  /** True only for code resolved from the CLI release itself (modules and built-in addons). */
  readonly fromRelease: boolean;
  readonly origin: AddonOrigin;
  /** Host of the lockfile `resolved` URL, when there is one. */
  readonly resolvedHost?: string | undefined;
}

export const hostOfResolved = (resolved: string | undefined): string | undefined => {
  if (resolved === undefined) return undefined;
  try {
    return new URL(resolved).host.toLowerCase();
  } catch {
    return undefined;
  }
};

export const findModule = (policy: Policy, packageName: string): PolicyModule | undefined =>
  policy.modules.find((entry) => entry.packageName === packageName);

export const findCatalogEntry = (policy: Policy, packageName: string): CatalogEntry | undefined =>
  policy.catalog.find((entry) => entry.packageName === packageName);

/** Trust tier of a package, recomputed on every run (REQ-POL-03). Total and pure. */
export const computeTrust = (policy: Policy, input: TrustInput): TrustTier => {
  if (input.fromRelease) {
    const builtin =
      findModule(policy, input.packageName) !== undefined ||
      findCatalogEntry(policy, input.packageName)?.builtin === true;
    return builtin ? "builtin" : "community";
  }
  if (input.origin !== "registry") return "community";
  if (findCatalogEntry(policy, input.packageName) === undefined) return "community";
  const host = input.resolvedHost?.toLowerCase();
  return host !== undefined && policy.trustedRegistries.includes(host) ? "official" : "community";
};
