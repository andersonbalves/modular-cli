# 0006. W3C trace context propagation to corporate services

- Status: accepted
- Date: 2026-12-11

## Context

Many commands call corporate HTTP services that are instrumented with Datadog APM. A trace that starts in the CLI and continues in those services shows the whole operation end to end. This needs the trace context to travel with the HTTP request, not anything in the backend.

## Decision

1. **The host injects W3C `traceparent` (and `tracestate` when present)** into outgoing `fetch` requests made during a command, using the same `node:diagnostics_channel` hook as ADR 0005. Addon authors do nothing.
2. **Propagation uses an allowlist.** Headers are injected only for hosts matching `telemetry.propagationTargets` in the policy (root ADR 0009), shipped with the release; `config.yaml` cannot change them. A host matches exactly (lowercase `host`, with the port only when it is not the scheme's default). Requests to other hosts get no trace headers, and a `traceparent` the addon set itself is never overwritten.
3. **CLI spans use 128-bit trace ids** and are exported through the collector path of ADR 0005, so the CLI spans and the server spans share one trace id in Datadog.
4. **The sampled flag in `traceparent` reflects the CLI's sampling decision**, so servers do not keep fragments of traces the CLI discarded.

## Consequences

- Server-side services must accept W3C trace context. Recent Datadog tracers support the `tracecontext` propagation style, but the version and `DD_TRACE_PROPAGATION_STYLE` setting of each service must be confirmed; this is outside the CLI's control.
- CLI spans reach the backend seconds after the server spans (ADR 0005), so the trace becomes complete with a small delay.
- Proxies or gateways that strip headers break the link; this must be checked in a real environment.
- Local acceptance tests can prove propagation with an HTTP stub that records the received `traceparent` and an assertion that the same trace id reached the emulated Datadog collector.

## Alternatives considered

- **Datadog-specific headers (`x-datadog-*`).** Rejected: vendor-specific; W3C is the OpenTelemetry standard and Datadog tracers accept it.
- **Propagate to every host.** Rejected: leaks trace identifiers to third parties.
