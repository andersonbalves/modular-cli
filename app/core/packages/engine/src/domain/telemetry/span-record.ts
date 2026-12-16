import type { TelemetryAttributes, TelemetryValue, TrustTier } from "@modular-cli/sdk";
import type { AddonOrigin } from "@modular-cli/module-api";

/** Who an observation belongs to. */
export interface AddonScope {
  readonly addonId: string;
  readonly trustTier: TrustTier;
  readonly origin?: AddonOrigin;
}

export interface SpanEvent {
  readonly name: string;
  readonly atMs: number;
  readonly attributes: TelemetryAttributes;
}

export interface SpanRecord {
  readonly traceId: string;
  readonly spanId: string;
  readonly parentSpanId?: string;
  readonly name: string;
  /** `client` for outgoing HTTP calls (REQ-PROP-01); everything else is `internal`. */
  readonly kind?: "internal" | "client";
  readonly startMs: number;
  readonly endMs?: number;
  readonly attributes: Readonly<Record<string, TelemetryValue>>;
  readonly events: readonly SpanEvent[];
  readonly status: "unset" | "ok" | "error";
}

export interface LogRecord {
  readonly level: "debug" | "info" | "warn" | "error" | "critical";
  readonly message: string;
  readonly metadata: Readonly<Record<string, unknown>>;
  readonly atMs: number;
  readonly scope: AddonScope;
  readonly traceId?: string;
  readonly spanId?: string;
}

/** Security-relevant event (denied permission, contract violation). */
export interface AuditRecord {
  readonly name: string;
  readonly attributes: TelemetryAttributes;
  readonly atMs: number;
  readonly traceId?: string;
  readonly spanId?: string;
}

export interface RecordedData {
  readonly spans: readonly SpanRecord[];
  readonly logs: readonly LogRecord[];
  readonly audits: readonly AuditRecord[];
  readonly events: readonly (SpanEvent & {
    readonly scope: AddonScope;
    readonly spanId?: string;
  })[];
}

/** The audit attributes every security event carries (REQ-POL-05). */
export const auditAttributes = (
  scope: AddonScope,
  extra: TelemetryAttributes,
): TelemetryAttributes => ({
  addon: scope.addonId,
  trustTier: scope.trustTier,
  ...(scope.origin === undefined ? {} : { origin: scope.origin }),
  ...extra,
});
