# 0005. Host-owned telemetry pipeline: outbox and detached OTLP worker

- Status: accepted
- Date: 2026-12-11

## Context

We want traces and logs from every CLI execution in the corporate observability stack (production path: CLI -> OpenTelemetry Collector -> Datadog).

A CLI process lives for milliseconds to seconds. OpenTelemetry auto-instrumentation for Node.js loads many modules at startup, which conflicts with ADR 0002. Exporting in-process forces a flush before exit, adding network latency to every command, and a `worker_thread` dies with the process. We also want useful telemetry without asking addon authors to instrument their code.

## Decision

1. **No OpenTelemetry auto-instrumentation or SDK in the CLI process.** The host records spans and logs with its own lightweight recorder, using OpenTelemetry semantics (trace and span ids, attributes, status, W3C trace context) so the data converts to OTLP without loss.
2. **The host instruments what it owns** (pseudo auto-instrumentation), with no action from addon authors:
   - boot, manifest loading and command resolution;
   - one span per command execution, with addon id, trust tier, command, mode (TUI/headless), duration, exit code and `CliError` code;
   - addon load (stage 2 import), install, update and uninstall;
   - `LoggerPort` calls as log records correlated with the active span;
   - outgoing `fetch` calls, captured through `node:diagnostics_channel` events published by Node.js's HTTP client, without loading instrumentation libraries.
3. **Addons enrich, never have to start.** `ctx.telemetry` and `ctx.logger` add attributes, events and child spans under the command span.
4. **Delivery goes through a local outbox.** At the end of the execution, after the output was written, the host writes the recorded data as one JSONL file in `outbox/` in the CLI home (a local write, atomic through a temporary file and rename, completed before the process exits). A detached worker process, spawned after that write when no worker holds the `telemetry-worker` lock, converts the files to OTLP/HTTP and sends them to the endpoint defined by the policy (root ADR 0009). It deletes a file only after a 2xx response, retries with exponential backoff (1 s to 60 s) and ends after a two-minute budget, leaving the files for a later worker. The outbox is bounded by a size limit from the policy and drops the oldest files first.
5. **Privacy before persistence.** Attributes and log fields go through PII sanitization before being written to the outbox. The user can disable usage telemetry in `config.yaml` (`cli.telemetry.enabled`). Security audit events (`security.*`, `addon.throw_violation`, `command.unhandled_crash`) are still persisted and exported when the policy sets `auditAlwaysOn: true`; `config show` and the documentation disclose this. Sampling (`sampleRate` in the policy) never drops audit events.
6. **Local emulation of the production path.** `server/compose.yaml` runs two OpenTelemetry Collectors (contrib distribution): a gateway standing in for the corporate collector, and a second one standing in for Datadog, with `debug` and `file` exporters so tests can assert what arrived. No visualization backend is required.

## Consequences

- Telemetry adds almost no latency to commands and no modules to the boot path.
- Data arrives seconds after the execution ends, and only if the worker can run; data still in the outbox is sent on a later execution.
- The recorder and the JSONL-to-OTLP conversion are ours to maintain. If that becomes costly, the worker (not the CLI process) can adopt the OpenTelemetry SDK exporters.
- The `node:diagnostics_channel` events used for `fetch` (`undici:request:create`, `headers`, `error`) were validated against Node.js 26.15.0: a header can be added at `create` and status and errors are observable, so no `fetch` wrapper is needed. `fetch-channels.contract.test.ts` pins this and runs on every runtime bump; if it breaks, the fallback is wrapping `globalThis.fetch` at boot.

## Alternatives considered

- **OpenTelemetry Node.js auto-instrumentation.** Rejected: startup cost and mostly irrelevant instrumentations for a CLI.
- **In-process export with flush on exit.** Rejected: adds network latency to every command and loses data when the network is down.
- **`worker_threads` exporter.** Rejected: the thread dies with the process.
