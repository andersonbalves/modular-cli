import type { GrantedPermissions, TrustTier } from "../manifest/permissions.js";
import type { AuthPort } from "./auth-port.js";
import type { ConfigPort } from "./config-port.js";
import type { LoggerPort } from "./logger-port.js";
import type { TelemetryPort } from "./telemetry-port.js";

/**
 * The services the host hands to an addon (REQ-PORT-01). No installed-addon list, trust policy,
 * install policy, file system or process access.
 */
export interface AddonContext {
  readonly addonId: string;
  /** Computed by the host, never declared by the addon. */
  readonly trustTier: TrustTier;
  /** Granted, not declared. */
  readonly permissions: GrantedPermissions;
  readonly config: ConfigPort;
  readonly logger: LoggerPort;
  readonly telemetry: TelemetryPort;
  readonly auth: AuthPort;
}
