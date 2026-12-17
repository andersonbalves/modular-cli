import { posix, win32 } from "node:path";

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

const PREFIX_LINE = /^\s*prefix\s*=\s*(.*?)\s*$/im;
const SCOPED_ENV = /^npm_config_(@[^:]+):registry$/i;

export interface NpmEnvironment {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly nodePath: string;
  readonly platform: string;
}

const envValue = (env: NpmEnvironment["env"], key: string): string | undefined =>
  Object.entries(env).find(
    ([name, value]) => name.toLowerCase() === `npm_config_${key}` && value !== "",
  )?.[1];

/**
 * Where the CLI's npm reads its global configuration: `globalconfig`, else `<prefix>/etc/npmrc`, the
 * prefix coming from the environment, the user's file or the location of Node.js.
 */
export const globalNpmrcPath = (
  { env, nodePath, platform }: NpmEnvironment,
  userNpmrc: string | undefined,
): string => {
  const configured = envValue(env, "globalconfig");
  if (configured !== undefined) return configured;
  const path = platform === "win32" ? win32 : posix;
  const prefix =
    envValue(env, "prefix") ??
    PREFIX_LINE.exec(userNpmrc ?? "")?.[1] ??
    (platform === "win32" ? path.dirname(nodePath) : path.dirname(path.dirname(nodePath)));
  return path.join(prefix, "etc", "npmrc");
};

/** The registries set by `npm_config_*` variables, by scope. */
export const envRegistriesOf = (env: NpmEnvironment["env"]): Readonly<Record<string, string>> => {
  const registry = envValue(env, "registry");
  return Object.fromEntries([
    ...(registry === undefined ? [] : [["default", registry]]),
    ...Object.entries(env).flatMap(([name, value]) => {
      const scope = SCOPED_ENV.exec(name)?.[1];
      return scope === undefined || value === undefined || value === ""
        ? []
        : [[scope.toLowerCase(), value]];
    }),
  ]) as Record<string, string>;
};

const hostOf = (value: string): string | undefined => {
  try {
    const url = new URL(value.replace(/^["']|["']$/g, ""));
    return url.protocol === "http:" || url.protocol === "https:" ? url.host : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Only registry lines are read, so tokens elsewhere in a file are never touched. As in npm, the
 * environment wins over the user's file, which wins over the global one.
 */
export const registryConfigOf = (
  files: readonly (string | undefined)[],
  envRegistries: Readonly<Record<string, string>>,
): RegistryConfig => {
  const values = new Map<string, string>();
  for (const file of files) {
    for (const line of (file ?? "").split(/\r?\n/)) {
      const match = REGISTRY_LINE.exec(line);
      if (match?.[2] !== undefined) values.set(match[1]?.toLowerCase() ?? "default", match[2]);
    }
  }
  for (const [scope, value] of Object.entries(envRegistries)) values.set(scope, value);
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
