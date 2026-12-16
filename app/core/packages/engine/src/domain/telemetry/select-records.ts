import type { RecordedData } from "./span-record.js";

/** Which parts of a run's recorded data may leave the machine (REQ-TEL-04, REQ-TEL-05). */
export interface DeliveryDecision {
  /** `cli.telemetry.enabled` from `config.yaml`. */
  readonly usageEnabled: boolean;
  /** `telemetry.auditAlwaysOn` from the policy. */
  readonly auditAlwaysOn: boolean;
  /** The sampling decision taken once at command start. */
  readonly sampled: boolean;
}

/**
 * Usage data (spans, logs, events) needs both the user's consent and a sampled trace. Audit events
 * are never dropped by sampling, and survive the user's opt-out only when the policy asks for it.
 */
export const selectRecords = (data: RecordedData, decision: DeliveryDecision): RecordedData => {
  const usage = decision.usageEnabled && decision.sampled;
  const audit = decision.usageEnabled || decision.auditAlwaysOn;
  return {
    spans: usage ? data.spans : [],
    logs: usage ? data.logs : [],
    events: usage ? data.events : [],
    audits: audit ? data.audits : [],
  };
};

export const hasRecords = (data: RecordedData): boolean =>
  data.spans.length + data.logs.length + data.events.length + data.audits.length > 0;

/** The sampling decision for one execution, from a draw in [0, 1) (REQ-TEL-05). */
export const decideSampling = (sampleRate: number, unit: number): boolean =>
  sampleRate >= 1 ? true : sampleRate <= 0 ? false : unit < sampleRate;

/** Turns 8 hex digits (32 random bits) into a number in [0, 1). */
export const unitFromHex = (hex: string): number => Number.parseInt(hex.slice(0, 8), 16) / 2 ** 32;
