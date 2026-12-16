export interface RegistryHosts {
  /** `default` or the npm scope. */
  readonly scope: string;
  /** Host and port only: never credentials, path or query. */
  readonly host: string;
}

export interface RegistryConfig {
  readonly registries: readonly RegistryHosts[];
  /** A registry entry that is not an http(s) URL; its value is not kept. */
  readonly invalid: boolean;
}

export const DEFAULT_REGISTRY_HOST = "registry.npmjs.org";

const REGISTRY_LINE = /^\s*(?:(@[a-z0-9][a-z0-9._-]*):)?registry\s*=\s*(.*?)\s*$/i;

const hostOf = (value: string): string | undefined => {
  try {
    const url = new URL(value.replace(/^["']|["']$/g, ""));
    return url.protocol === "http:" || url.protocol === "https:" ? url.host : undefined;
  } catch {
    return undefined;
  }
};

/** Only registry lines are read, so tokens elsewhere in the file are never touched. */
export const registryConfigOf = (
  npmrc: string | undefined,
  envRegistry: string | undefined,
): RegistryConfig => {
  const values = new Map<string, string>();
  for (const line of (npmrc ?? "").split(/\r?\n/)) {
    const match = REGISTRY_LINE.exec(line);
    if (match?.[2] !== undefined) values.set(match[1]?.toLowerCase() ?? "default", match[2]);
  }
  if (envRegistry !== undefined && envRegistry !== "") values.set("default", envRegistry);
  if (!values.has("default")) values.set("default", `https://${DEFAULT_REGISTRY_HOST}`);
  const registries: RegistryHosts[] = [];
  let invalid = false;
  for (const [scope, value] of values) {
    const host = hostOf(value);
    if (host === undefined) invalid = true;
    else registries.push({ scope, host });
  }
  return {
    registries: registries.sort((a, b) => (a.scope < b.scope ? -1 : a.scope > b.scope ? 1 : 0)),
    invalid,
  };
};
