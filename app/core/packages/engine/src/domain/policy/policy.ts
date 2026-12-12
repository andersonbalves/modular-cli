import type { PermissionCeiling } from "@modular-cli/module-api";

export type { PermissionCeiling };

export interface PolicyModule {
  readonly packageName: string;
  readonly ceiling: PermissionCeiling;
}

export interface CatalogEntry {
  readonly packageName: string;
  readonly label: string;
  readonly category: string;
  readonly summary: string;
  readonly builtin: boolean;
  readonly ceiling: PermissionCeiling;
  /** Packages whose install scripts may run when installing this addon (used by `addon-lifecycle`). */
  readonly installScripts: readonly string[];
}

/**
 * The addon policy (ADR 0009). Environment ceilings list allowed variable names;
 * the single entry `"*"` allows any valid name.
 */
export interface Policy {
  readonly identity: {
    readonly issuer: string;
    readonly clientId: string;
    readonly scopes: readonly string[];
    readonly audiences: readonly string[];
    readonly browser: "open" | "headless";
  };
  readonly modules: readonly PolicyModule[];
  readonly catalog: readonly CatalogEntry[];
  /** Registry hosts (host or host:port, lowercase) that can vouch for official addons. */
  readonly trustedRegistries: readonly string[];
  readonly allowAddonInstall: boolean;
  readonly allowCommunityAddons: boolean;
  readonly communityCeiling: PermissionCeiling;
}

export const ANY_ENV = "*";

export const ceilingAllowsEnv = (ceiling: PermissionCeiling, name: string): boolean =>
  ceiling.env.includes(ANY_ENV) || ceiling.env.includes(name);
