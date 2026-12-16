import { cliError, err, ok, type CliError, type Result } from "@modular-cli/sdk";

export type UpdateTarget =
  | { readonly version: string; readonly channel?: never }
  | { readonly channel?: "latest" | "dev"; readonly version?: never };
export interface RegistryReleases {
  readonly versions: readonly string[];
  readonly tags: Readonly<Partial<Record<"latest" | "dev", string>>>;
}
export interface InstalledVersion {
  readonly version: string;
  readonly nodeVersion: string;
}

export function resolveTarget(
  registry: RegistryReleases,
  target: UpdateTarget,
  active: string,
): Result<{ readonly version: string; readonly upToDate: boolean }, CliError> {
  const channel = target.channel ?? "latest";
  const version = target.version ?? registry.tags[channel];
  if (version === undefined || !registry.versions.includes(version)) {
    const requested = target.version ?? channel;
    return err(
      cliError.notFound("VERSION_NOT_FOUND", `A versão ${requested} não existe no registry.`),
    );
  }
  return ok({ version, upToDate: version === active });
}

/** In-use versions remain until a subsequent collection after their leases are released. */
export function planRetention(
  versions: readonly InstalledVersion[],
  runtimes: readonly string[],
  active: string,
  previous: string | undefined,
  inUse: readonly string[],
): { readonly removeVersions: readonly string[]; readonly removeRuntimes: readonly string[] } {
  const keep = new Set([active, previous, ...inUse]);
  const keptRuntimes = new Set(
    versions.filter((item) => keep.has(item.version)).map((item) => item.nodeVersion),
  );
  return {
    removeVersions: versions.filter((item) => !keep.has(item.version)).map((item) => item.version),
    removeRuntimes: runtimes.filter((runtime) => !keptRuntimes.has(runtime)),
  };
}
