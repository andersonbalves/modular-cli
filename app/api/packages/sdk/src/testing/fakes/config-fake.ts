import type { ConfigPort, PublicCliSettings } from "../../domain/ports/config-port.js";

export interface ConfigFakeOptions {
  readonly env: Readonly<Record<string, string>>;
  readonly grantedEnv: readonly string[];
  readonly cwd: string;
  readonly cliSettings: PublicCliSettings;
  readonly addonSettings: unknown;
}

/** In-memory `ConfigPort`: environment reads are allowlisted by the granted names (REQ-PORT-02). */
export const createConfigFake = (options: ConfigFakeOptions): ConfigPort => ({
  getEnv: (key) => (options.grantedEnv.includes(key) ? options.env[key] : undefined),
  getCwd: () => options.cwd,
  getCliSettings: () => ({ ...options.cliSettings }),
  getAddonSettings: <T>() => options.addonSettings as T,
});
