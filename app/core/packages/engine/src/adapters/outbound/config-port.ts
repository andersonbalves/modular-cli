import type { ConfigPort, GrantedPermissions, PublicCliSettings } from "@modular-cli/sdk";
import type { SettingsRecord } from "../../domain/execution/addon-settings.js";

export interface ConfigPortInput {
  /** The process environment, read once by the shell and passed in. */
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly cwd: string;
  readonly permissions: GrantedPermissions;
  readonly cliSettings: PublicCliSettings;
  /** The addon's own section merged with its secrets, already decoded with its schema when it has one. */
  readonly addonSettings: SettingsRecord;
  /** Called every time the addon asks for an environment variable it does not effectively have. */
  readonly onEnvDenied: (name: string) => void;
}

/** The `ConfigPort` an addon sees: allowlisted environment only, public settings and its own section (REQ-EXEC-02). */
export const createConfigPort = (input: ConfigPortInput): ConfigPort => ({
  getEnv: (key) => {
    if (input.permissions.env.includes(key)) return input.env[key];
    input.onEnvDenied(key);
    return undefined;
  },
  getCwd: () => input.cwd,
  getCliSettings: () => input.cliSettings,
  getAddonSettings: <T = Readonly<Record<string, unknown>>>(): T => input.addonSettings as T,
});
