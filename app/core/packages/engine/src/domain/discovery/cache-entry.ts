import type { AddonManifest, CliError, PermissionDeclaration } from "@modular-cli/sdk";
import type { InstalledPackage } from "./reconcile-installed.js";

export const CACHE_SCHEMA_VERSION = 1;

/** Identity of one installed package build. A different key means the cached manifest is stale. */
export interface CacheKey {
  readonly version: string;
  readonly integrity?: string;
  /** Part of the key because trust depends on the registry host. */
  readonly resolved?: string;
}

export interface CommandData {
  readonly path: readonly string[];
  readonly summary: string;
  readonly description?: string;
  readonly examples?: readonly string[];
  /** No headless handler: the command needs a terminal (REQ-CMD-05). */
  readonly viewOnly?: true;
  readonly args: readonly {
    readonly name: string;
    readonly description?: string;
    readonly required?: boolean;
    readonly variadic?: boolean;
  }[];
  readonly options: readonly {
    readonly name: string;
    readonly short?: string;
    readonly description?: string;
    readonly type: "string" | "number" | "boolean";
    readonly required?: boolean;
    /** A `string` option given without a value is `true`. */
    readonly valueOptional?: boolean;
  }[];
}

/** The data part of a manifest: everything needed to build the command tree without importing code. */
export interface ManifestData {
  readonly id: string;
  readonly apiVersion: number;
  readonly description: string;
  readonly commandPrefix?: string;
  readonly commands: readonly CommandData[];
  readonly permissions: PermissionDeclaration;
  readonly configFields: readonly {
    readonly key: string;
    readonly description: string;
    readonly type: "string" | "number" | "boolean";
    readonly required?: boolean;
    readonly secret?: boolean;
  }[];
}

export type CacheEntry =
  | { readonly key: CacheKey; readonly status: "valid"; readonly manifest: ManifestData }
  | { readonly key: CacheKey; readonly status: "invalid"; readonly error: string };

export interface ManifestCache {
  readonly schemaVersion: typeof CACHE_SCHEMA_VERSION;
  readonly cliVersion: string;
  readonly entries: Readonly<Record<string, CacheEntry>>;
}

export const keyOf = (pkg: InstalledPackage): CacheKey => ({
  version: pkg.version,
  ...(pkg.integrity === undefined ? {} : { integrity: pkg.integrity }),
  ...(pkg.resolved === undefined ? {} : { resolved: pkg.resolved }),
});

export const sameKey = (a: CacheKey, b: CacheKey): boolean =>
  a.version === b.version && a.integrity === b.integrity && a.resolved === b.resolved;

/**
 * Config field keys the raw manifest declares `secret: true`. The SDK validator keeps only the fields of
 * its contract and drops `secret`, so the host reads the flag from the imported value (REQ-EXEC-02).
 */
export const secretFlagsOf = (raw: unknown): ReadonlySet<string> => {
  const fields = (raw as { configFields?: unknown } | null | undefined)?.configFields;
  if (!Array.isArray(fields)) return new Set();
  return new Set(
    fields.flatMap((field: unknown) => {
      const candidate = field as { key?: unknown; secret?: unknown } | null;
      return candidate?.secret === true && typeof candidate.key === "string" ? [candidate.key] : [];
    }),
  );
};

/** Strips loaders and functions: the cache holds data only (REQ-DISC-02). */
export const toManifestData = (manifest: AddonManifest, raw?: unknown): ManifestData => ({
  id: manifest.id,
  apiVersion: manifest.apiVersion,
  description: manifest.description,
  ...(manifest.commandPrefix === undefined ? {} : { commandPrefix: manifest.commandPrefix }),
  commands: manifest.commands.map((command) => ({
    path: [...command.path],
    summary: command.summary,
    ...(command.description === undefined ? {} : { description: command.description }),
    ...(command.examples === undefined ? {} : { examples: [...command.examples] }),
    // Only a view can run it, so help marks it interactive (REQ-CMD-03).
    ...(command.loadHeadless === undefined ? { viewOnly: true as const } : {}),
    args: (command.args ?? []).map((arg) => ({ ...arg })),
    options: (command.options ?? []).map((option) => ({ ...option })),
  })),
  permissions: {
    ...(manifest.permissions?.auth === undefined ? {} : { auth: manifest.permissions.auth }),
    ...(manifest.permissions?.env === undefined ? {} : { env: [...manifest.permissions.env] }),
    ...(manifest.permissions?.spawn === undefined
      ? {}
      : { spawn: [...manifest.permissions.spawn] }),
  },
  configFields: (manifest.configFields ?? []).map((field) => ({
    ...field,
    ...(secretFlagsOf(raw).has(field.key) ? { secret: true } : {}),
  })),
});

export const entryOfOutcome = (
  key: CacheKey,
  outcome:
    | { readonly manifest: AddonManifest; readonly raw?: unknown }
    | { readonly error: CliError },
): CacheEntry =>
  "manifest" in outcome
    ? { key, status: "valid", manifest: toManifestData(outcome.manifest, outcome.raw) }
    : { key, status: "invalid", error: outcome.error.code };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isText = (value: unknown): value is string => typeof value === "string";
const isOptionalText = (value: unknown): boolean => value === undefined || isText(value);

const isKey = (value: unknown): value is CacheKey =>
  isRecord(value) &&
  isText(value["version"]) &&
  isOptionalText(value["integrity"]) &&
  isOptionalText(value["resolved"]);

const isManifestData = (value: unknown): value is ManifestData =>
  isRecord(value) &&
  isText(value["id"]) &&
  typeof value["apiVersion"] === "number" &&
  isText(value["description"]) &&
  isOptionalText(value["commandPrefix"]) &&
  Array.isArray(value["commands"]) &&
  value["commands"].every(
    (command) =>
      isRecord(command) &&
      Array.isArray(command["path"]) &&
      command["path"].length > 0 &&
      command["path"].every(isText) &&
      isText(command["summary"]) &&
      isOptionalText(command["description"]) &&
      Array.isArray(command["args"]) &&
      Array.isArray(command["options"]),
  ) &&
  isRecord(value["permissions"]) &&
  Array.isArray(value["configFields"]);

const isEntry = (value: unknown): value is CacheEntry =>
  isRecord(value) &&
  isKey(value["key"]) &&
  ((value["status"] === "valid" && isManifestData(value["manifest"])) ||
    (value["status"] === "invalid" && isText(value["error"])));

export type CacheRead =
  | { readonly kind: "absent" }
  | { readonly kind: "corrupt" }
  | { readonly kind: "ok"; readonly cache: ManifestCache };

/** Decodes `manifest-cache.json`. Any structural problem makes the whole file `corrupt` (REQ-DISC-04). */
export const decodeCache = (text: string | undefined): CacheRead => {
  if (text === undefined) return { kind: "absent" };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { kind: "corrupt" };
  }
  if (
    !isRecord(raw) ||
    raw["schemaVersion"] !== CACHE_SCHEMA_VERSION ||
    !isText(raw["cliVersion"]) ||
    !isRecord(raw["entries"]) ||
    !Object.values(raw["entries"]).every(isEntry)
  ) {
    return { kind: "corrupt" };
  }
  return {
    kind: "ok",
    cache: {
      schemaVersion: CACHE_SCHEMA_VERSION,
      cliVersion: raw["cliVersion"],
      entries: raw["entries"] as Readonly<Record<string, CacheEntry>>,
    },
  };
};

export const encodeCache = (cache: ManifestCache): string => `${JSON.stringify(cache, null, 2)}\n`;

/** Decodes the build-time `builtin-manifests.json` (manifest data of modules and built-in addons by package). */
export const decodeBuiltinManifests = (
  text: string,
): Readonly<Record<string, ManifestData>> | undefined => {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return undefined;
  }
  return isRecord(raw) && Object.values(raw).every(isManifestData)
    ? (raw as Readonly<Record<string, ManifestData>>)
    : undefined;
};
