import type { StandardSchemaV1 } from "@standard-schema/spec";
import type { ApiVersion } from "./api-version.js";
import type { CommandDefinition } from "./command-definition.js";
import type { PermissionDeclaration } from "./permissions.js";

export interface ConfigField {
  /** Key of the value in the Addon's configuration section. */
  readonly key: string;
  /** One line shown by `config` commands. */
  readonly description: string;
  /** How the value is parsed. */
  readonly type: "string" | "number" | "boolean";
  /**
   * Whether the Addon needs the value to run.
   *
   * @defaultValue `false`
   */
  readonly required?: boolean;
  /** The value is kept in the host's secrets file, never in `config.yaml`. */
  readonly secret?: boolean;
}

/**
 * What an addon declares: static, side-effect-free data (REQ-ADDON-01). Importing a manifest module
 * never loads handler or view code.
 */
export interface AddonManifest {
  /** `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`, at most 40 characters. */
  readonly id: string;
  /** Name shown to people, such as in `addon list`. */
  readonly name: string;
  /** The Addon's semver version; matches its package version. */
  readonly version: string;
  /** Major version of the SDK contract the Addon was built for; the Host refuses one it does not support. */
  readonly apiVersion: ApiVersion;
  /** One line shown in the Addon list. */
  readonly description: string;
  /** The commands the Addon adds, each under its command prefix. */
  readonly commands: readonly CommandDefinition[];
  /** What the Addon asks for: session and environment variables. Omit to ask for nothing. */
  readonly permissions?: PermissionDeclaration;
  /** First command segment the addon owns; defaults to the addon id. */
  readonly commandPrefix?: string;
  /** Configuration values the Addon reads, shown by `config` commands. */
  readonly configFields?: readonly ConfigField[];
  /** Lazy: resolves to the Standard Schema of the addon's configuration section. */
  readonly loadConfigSchema?: () => Promise<StandardSchemaV1>;
}

/** Identity helper that keeps literal types and checks the shape at the definition site. */
export const defineAddon = <const M extends AddonManifest>(manifest: M): M => manifest;
