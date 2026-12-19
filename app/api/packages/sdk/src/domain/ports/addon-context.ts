import type { GrantedPermissions, TrustTier } from "../manifest/permissions.js";
import type { AuthPort } from "./auth-port.js";
import type { ConfigPort } from "./config-port.js";
import type { LoggerPort } from "./logger-port.js";
import type { ProcessPort } from "./process-port.js";
import type { TelemetryPort } from "./telemetry-port.js";

/**
 * The services the host hands to an addon (REQ-PORT-01). No installed-addon list, trust policy,
 * install policy or file system access, and process access only through `process`.
 */
export interface AddonContext {
  /** The Addon's manifest `id`. */
  readonly addonId: string;
  /** Computed by the host, never declared by the addon. */
  readonly trustTier: TrustTier;
  /** Granted, not declared. */
  readonly permissions: GrantedPermissions;
  /** Reads the settings, working directory and granted environment variables. */
  readonly config: ConfigPort;
  /** Writes log records owned by the Host. */
  readonly logger: LoggerPort;
  /** Records events and spans owned by the Host. */
  readonly telemetry: TelemetryPort;
  /** The signed-in session and authenticated HTTP requests; needs the `auth` permission. */
  readonly auth: AuthPort;
  /** Starts the executables granted through `permissions.spawn`. */
  readonly process: ProcessPort;
}
