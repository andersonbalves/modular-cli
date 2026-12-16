import type { StandardSchemaV1 } from "@standard-schema/spec";
import type { ApiVersion } from "./api-version.js";
import type { CommandDefinition } from "./command-definition.js";
import type { PermissionDeclaration } from "./permissions.js";

export interface ConfigField {
  readonly key: string;
  readonly description: string;
  readonly type: "string" | "number" | "boolean";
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
  readonly name: string;
  readonly version: string;
  readonly apiVersion: ApiVersion;
  readonly description: string;
  readonly commands: readonly CommandDefinition[];
  readonly permissions?: PermissionDeclaration;
  /** First command segment the addon owns; defaults to the addon id. */
  readonly commandPrefix?: string;
  readonly configFields?: readonly ConfigField[];
  /** Lazy: resolves to the Standard Schema of the addon's configuration section. */
  readonly loadConfigSchema?: () => Promise<StandardSchemaV1>;
}

/** Identity helper that keeps literal types and checks the shape at the definition site. */
export const defineAddon = <const M extends AddonManifest>(manifest: M): M => manifest;
