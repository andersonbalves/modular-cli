import type { InstalledAddonView, PolicyView } from "@modular-cli/module-api";
import type { Block, JsonValue } from "@modular-cli/sdk";

export interface AddonListRow {
  readonly packageName: string;
  readonly version: string;
  readonly trustTier: string;
  readonly origin: string;
  readonly enabled: boolean;
  readonly permissions: string;
  readonly status: string;
}

const formatPermissions = (effective: {
  readonly auth: boolean;
  readonly env: readonly string[];
  readonly spawn?: readonly string[];
}): string => {
  const parts: string[] = [];
  if (effective.auth) parts.push("auth");
  if (effective.env.length > 0) parts.push(`env:${effective.env.join(",")}`);
  if ((effective.spawn ?? []).length > 0) parts.push(`spawn:${effective.spawn!.join(",")}`);
  return parts.length > 0 ? parts.join(" ") : "nenhuma";
};

/** The same wording for one permission set; `auth` is absent for grants, which only carry variables. */
export const describePermissions = (
  auth: boolean | undefined,
  env: readonly string[],
  spawn: readonly string[] = [],
): string => formatPermissions({ auth: auth === true, env, spawn });

/**
 * Combines modules, built-in catalog addons and installed addons into a unified list for `addon list`
 * (REQ-ADM-01). Invalid entries appear with status `invalid (<errorCode>)`.
 */
export const buildAddonListEntries = (
  policy: PolicyView,
  installed: readonly InstalledAddonView[],
): readonly AddonListRow[] => {
  const rows: AddonListRow[] = [];
  const seen = new Set<string>();

  for (const mod of policy.modules) {
    seen.add(mod.packageName);
    rows.push({
      packageName: mod.packageName,
      version: "builtin",
      trustTier: "builtin",
      origin: "local",
      enabled: true,
      permissions: formatPermissions(mod.ceiling),
      status: "valid",
    });
  }

  for (const entry of policy.catalog) {
    if (!entry.builtin || seen.has(entry.packageName)) continue;
    seen.add(entry.packageName);
    rows.push({
      packageName: entry.packageName,
      version: "builtin",
      trustTier: "builtin",
      origin: "local",
      enabled: true,
      permissions: formatPermissions(entry.ceiling),
      status: "valid",
    });
  }

  for (const pkg of installed) {
    if (seen.has(pkg.packageName)) continue;
    rows.push({
      packageName: pkg.packageName,
      version: pkg.version || "-",
      trustTier: pkg.trustTier,
      origin: pkg.source ? `${pkg.origin} (${pkg.source})` : pkg.origin,
      enabled: pkg.enabled,
      permissions: formatPermissions(pkg.effective),
      status: pkg.cache.status === "valid" ? "valid" : `invalid (${pkg.cache.errorCode})`,
    });
  }

  return rows;
};

export const toAddonListTable = (
  rows: readonly AddonListRow[],
): Extract<Block, { kind: "table" }> => ({
  kind: "table",
  columns: [
    { key: "packageName", header: "Pacote" },
    { key: "version", header: "Versão" },
    { key: "trustTier", header: "Confiança" },
    { key: "origin", header: "Origem" },
    { key: "enabled", header: "Ativo" },
    { key: "permissions", header: "Permissões" },
    { key: "status", header: "Status" },
  ],
  rows: rows.map((row) => ({
    packageName: row.packageName,
    version: row.version,
    trustTier: row.trustTier,
    origin: row.origin,
    enabled: row.enabled ? "sim" : "não",
    permissions: row.permissions,
    status: row.status,
  })),
});

export const toAddonListJson = (rows: readonly AddonListRow[]): JsonValue =>
  rows.map((row) => ({
    packageName: row.packageName,
    version: row.version,
    trustTier: row.trustTier,
    origin: row.origin,
    enabled: row.enabled,
    permissions: row.permissions,
    status: row.status,
  }));
