import type { CommandData, ManifestData, CacheEntry } from "../discovery/cache-entry.js";
import { keyOf, sameKey } from "../discovery/cache-entry.js";
import { buildCommandTree, type CommandNode } from "../discovery/command-tree.js";
import { buildSources, type CommandSource } from "../discovery/source.js";
import type { Policy } from "../policy/policy.js";
import { assessHome, type AssessedHome, type DiagnosticSnapshot } from "./snapshot.js";

export const CATALOG_VERSION = 1;

export type Unknown = "unknown";

export interface CatalogCommand {
  readonly path: readonly string[];
  readonly summary: string;
  readonly description?: string;
  readonly examples?: readonly string[];
  readonly origin: {
    readonly kind: "host" | "builtin" | "installed";
    readonly addonId: string;
    readonly packageName: string;
    readonly version?: string;
  };
  readonly arguments: readonly {
    readonly name: string;
    readonly required: boolean;
    readonly variadic: boolean;
    readonly description?: string;
  }[];
  readonly options: readonly {
    readonly name: string;
    readonly short?: string;
    readonly type: "string" | "number" | "boolean";
    readonly required: boolean;
    readonly description?: string;
  }[];
  readonly outputs: "health-report" | "catalog" | "command" | Unknown;
  readonly requirements: {
    readonly auth: boolean;
    readonly env: readonly string[];
  };
  readonly effects: "read-only" | Unknown;
}

export interface CatalogDiagnostic {
  readonly code:
    | "ADDON_DISABLED"
    | "ADDON_METADATA_STALE"
    | "ADDON_INVALID"
    | "ADDON_BLOCKED"
    | "ADDON_HOME_UNAVAILABLE"
    | "CACHE_UNAVAILABLE"
    | "JOURNAL_PENDING_RECOVERY"
    | "DEV_ADDONS_NOT_INSPECTED"
    | "SNAPSHOT_CHANGED";
  readonly packageName?: string;
}

export interface CatalogV1 {
  readonly catalogVersion: typeof CATALOG_VERSION;
  /** Some command may be missing; see `diagnostics`. */
  readonly partial: boolean;
  readonly commands: readonly CatalogCommand[];
  readonly diagnostics: readonly CatalogDiagnostic[];
}

export interface CatalogInput {
  readonly policy: Policy;
  readonly builtinManifests: Readonly<Record<string, ManifestData>>;
  readonly snapshot: DiagnosticSnapshot;
  /** `MODULAR_CLI_DEV_ADDONS` names directories, whose manifests only an import could tell. */
  readonly devRequested: boolean;
}

/** Host queries: the only commands whose outputs and effects the host itself guarantees. */
const HOST_QUERIES: Readonly<Record<string, CatalogCommand["outputs"]>> = {
  "self doctor": "health-report",
  "self commands": "catalog",
  "self describe": "command",
};

/** Code unit order, so the result never depends on the locale. */
const compare = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

const comparePaths = (a: readonly string[], b: readonly string[]): number => {
  const shared = Math.min(a.length, b.length);
  for (let index = 0; index < shared; index += 1) {
    const order = compare(a[index]!, b[index]!);
    if (order !== 0) return order;
  }
  return a.length - b.length;
};

/** An allowlist: fields a cached manifest carries beyond these, such as defaults, are dropped. */
const commandOf = (data: CommandData, source: CommandSource): CatalogCommand => {
  const kind = source.kind === "module" ? "host" : source.kind;
  const query = source.kind === "module" ? HOST_QUERIES[data.path.join(" ")] : undefined;
  return {
    path: data.path,
    summary: data.summary,
    ...(data.description === undefined ? {} : { description: data.description }),
    ...(data.examples === undefined ? {} : { examples: data.examples }),
    origin: {
      kind: kind === "dev" ? "installed" : kind,
      addonId: source.addonId,
      packageName: source.packageName,
      ...(source.version === undefined ? {} : { version: source.version }),
    },
    arguments: data.args.map((arg) => ({
      name: arg.name,
      required: arg.required === true,
      variadic: arg.variadic === true,
      ...(arg.description === undefined ? {} : { description: arg.description }),
    })),
    options: data.options.map((option) => ({
      name: option.name,
      type: option.type,
      required: option.required === true,
      ...(option.short === undefined ? {} : { short: option.short }),
      ...(option.description === undefined ? {} : { description: option.description }),
    })),
    outputs: query ?? "unknown",
    requirements: { auth: source.declared.auth === true, env: [...(source.declared.env ?? [])] },
    effects: query === undefined ? "unknown" : "read-only",
  };
};

/** Cached entries the next boot would keep as they are; anything else would need an import. */
const currentEntries = (
  home: AssessedHome,
  cliVersion: string,
): Readonly<Record<string, CacheEntry>> => {
  if (home.addons.kind !== "read" || home.cache.kind !== "ok") return {};
  const { cache } = home.cache;
  if (cache.cliVersion !== cliVersion) return {};
  return Object.fromEntries(
    home.addons.installed.flatMap((addon) => {
      const entry = cache.entries[addon.packageName];
      return entry !== undefined && sameKey(entry.key, keyOf(addon))
        ? [[addon.packageName, entry] as const]
        : [];
    }),
  );
};

const flatten = (nodes: readonly CommandNode[]): readonly CatalogCommand[] =>
  nodes.flatMap((node) => [
    ...(node.command === undefined ? [] : [commandOf(node.command.data, node.command.source)]),
    ...flatten(node.children),
  ]);

/** The visible commands and why any is missing (REQ-DIAG-02). Nothing is imported or repaired. */
export const buildCatalog = (input: CatalogInput): CatalogV1 => {
  const { snapshot } = input;
  const home = assessHome(snapshot);
  const pending = snapshot.files.journal !== undefined;
  const installed =
    pending || snapshot.changed || home.addons.kind !== "read"
      ? []
      : [...home.addons.installed].sort((a, b) => compare(a.packageName, b.packageName));
  const entries = currentEntries(home, snapshot.runtime.cliVersion);
  const sources = buildSources({
    policy: input.policy,
    builtinManifests: input.builtinManifests,
    installed,
    cacheEntries: entries,
    devAddons: [],
    devRequested: false,
  });

  const diagnostics: CatalogDiagnostic[] = [];
  if (pending) diagnostics.push({ code: "JOURNAL_PENDING_RECOVERY" });
  if (snapshot.changed) diagnostics.push({ code: "SNAPSHOT_CHANGED" });
  if (home.addons.kind === "invalid-pointer" || home.addons.kind === "unreadable") {
    diagnostics.push({ code: "ADDON_HOME_UNAVAILABLE" });
  }
  if (installed.length > 0 && home.cache.kind !== "ok") {
    diagnostics.push({ code: "CACHE_UNAVAILABLE" });
  }
  const registered = new Set(sources.sources.map((source) => source.packageName));
  for (const { packageName, enabled } of installed) {
    if (registered.has(packageName)) continue;
    const entry = entries[packageName];
    const code = !enabled
      ? "ADDON_DISABLED"
      : entry === undefined
        ? "ADDON_METADATA_STALE"
        : entry.status === "invalid"
          ? "ADDON_INVALID"
          : "ADDON_BLOCKED";
    diagnostics.push({ code, packageName });
  }
  if (input.devRequested) diagnostics.push({ code: "DEV_ADDONS_NOT_INSPECTED" });

  return {
    catalogVersion: CATALOG_VERSION,
    partial: diagnostics.length > 0,
    commands: [...flatten(buildCommandTree(sources.sources).root)].sort((a, b) =>
      comparePaths(a.path, b.path),
    ),
    diagnostics,
  };
};

export const findCommand = (
  catalog: CatalogV1,
  path: readonly string[],
): CatalogCommand | undefined =>
  catalog.commands.find((command) => comparePaths(command.path, path) === 0);
