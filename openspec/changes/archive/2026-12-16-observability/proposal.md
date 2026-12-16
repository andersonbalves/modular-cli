# Proposal

## Why

`engine-host` records spans and logs in memory and discards them. To see CLI executions in the corporate observability stack (CLI → collector → Datadog), and to connect them to the traces of the corporate services they call, the recorded data must be persisted, exported off the critical path, and the trace context must travel with outgoing requests, as decided in root ADRs 0005 and 0006.

## What Changes

- Persist each execution's spans, logs and events as sanitized JSONL in `outbox/` (one file per execution, size-bounded, oldest dropped first).
- Spawn a detached telemetry worker when data is pending and none is running; it converts JSONL to OTLP/HTTP and exports with retry and backoff, deleting files only after success.
- Instrument outgoing `fetch` through `node:diagnostics_channel` (client spans) and inject W3C `traceparent`/`tracestate` only for policy `propagationTargets`.
- Add a `telemetry` section to the policy: OTLP endpoint, `propagationTargets`, outbox size limit, `sampleRate`, `auditAlwaysOn`.
- `cli.telemetry.enabled: false` in `config.yaml` disables usage telemetry; security audit events keep being exported when the policy sets `auditAlwaysOn: true`, and `config show` says so.
- PII sanitization before persistence (emails, tokens, home paths, URL query strings, secret config values).
- Add `--debug-telemetry` to print sanitized records to stderr.
- Add two OpenTelemetry Collectors (contrib) to `server/compose.yaml`: a gateway and an emulated Datadog with `debug` and `file` exporters.
- Update root ADRs 0005 and 0006 to read endpoint, limits and propagation targets from the policy.

## Capabilities

### New Capabilities

- `telemetry-pipeline`: persistence, sanitization, sampling, user opt-out and audit, the detached worker and export to the collector.
- `trace-propagation`: client spans for outgoing HTTP and W3C trace context injection limited to propagation targets.

### Modified Capabilities

- `addon-policy`: REQ-POL-02 gains the `telemetry` section (capability introduced by `engine-host`, modified by `auth-broker`).

## Impact

- **Projects and packages:** `app/core`: `packages/engine` (outbox writer, sanitizer, sampler, worker entry, OTLP mapping, `diagnostics_channel` hooks), `packages/cli` (`--debug-telemetry`, worker spawn at exit, policy `telemetry` for embedded/dev/test), `packages/modules/config-manager` (`config show` audit notice), `acceptance/`. `server/compose.yaml` and collector configs.
- **Public contracts:** none; `LoggerPort`/`TelemetryPort` keep their shapes. `--debug-telemetry` becomes a global flag.
- **CLI home:** first writer of `outbox/`; lock `telemetry-worker`.
- **Privacy:** audit events are sent even when the user disables telemetry, if the policy says so; documented in `config show` and docs.
- **Risk level:** rules (privacy, background process), no change to trust or permissions.
- **Non-goals:** OpenTelemetry SDK or auto-instrumentation in the CLI process; metrics; a visualization backend; real Datadog configuration; remote policy.
- **ADRs and docs:** root ADRs 0005 and 0006 updated; `docs/` observability guide (PT-BR) with the local collector setup; `GLOSSARY.md` (*Audit event*, *Sample rate*); `ROADMAP.md`.
- **References:** GLOSSARY.md (Outbox, Telemetry worker, Propagation targets, Policy); root ADRs 0002, 0005, 0006, 0009; `engine-host` REQ-EXEC-03/04; `sdk-foundation` REQ-PORT-04..06.
