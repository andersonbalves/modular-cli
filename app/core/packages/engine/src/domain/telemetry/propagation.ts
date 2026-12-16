/** The trace an outgoing request belongs to: the execution's trace and the client span's id. */
export interface TraceContext {
  readonly traceId: string;
  readonly spanId: string;
  /** The execution's sampling decision (REQ-PROP-03). */
  readonly sampled: boolean;
  readonly tracestate?: string;
}

/** W3C `traceparent`: version 00, trace id, parent span id, flags `01` sampled or `00` not. */
export const formatTraceparent = (
  context: Pick<TraceContext, "traceId" | "spanId" | "sampled">,
): string => `00-${context.traceId}-${context.spanId}-${context.sampled ? "01" : "00"}`;

/**
 * Whether the request's host is a propagation target (REQ-PROP-02). Exact match on the lowercase
 * host, with the port only when it is not the scheme's default (the form of `URL.host`).
 */
export const hostMatchesTarget = (url: string, targets: readonly string[]): boolean => {
  if (!URL.canParse(url)) return false;
  return targets.includes(new URL(url).host);
};

/** Trace headers for a request, or `undefined` when its host is not a propagation target. */
export const traceHeadersFor = (
  url: string,
  targets: readonly string[],
  context: TraceContext,
): Readonly<Record<string, string>> | undefined =>
  hostMatchesTarget(url, targets)
    ? {
        traceparent: formatTraceparent(context),
        ...(context.tracestate === undefined ? {} : { tracestate: context.tracestate }),
      }
    : undefined;
