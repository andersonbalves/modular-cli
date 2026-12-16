# Design

## Context

Root ADR 0005 decided a host-owned recorder, a JSONL outbox and a detached OTLP worker with no OpenTelemetry SDK in the CLI process; root ADR 0006 decided W3C propagation to an allowlist. `engine-host` already records spans and logs in memory with `AsyncLocalStorage` parenting and W3C-sized ids. Decisions taken while exploring: endpoint, propagation targets, outbox limit and sampling live in the policy; the user can disable usage telemetry; audit events stay on when the policy sets `auditAlwaysOn`. Motivation: see proposal.md.

## Goals / Non-Goals

**Goals:**

- Zero network work on the command's critical path.
- Nothing leaves the machine unsanitized.
- A test can prove a full trace, from command span to the server's received `traceparent`, through both collectors.

**Non-Goals:**

- Metrics, profiles, exemplars.
- Exporting from the CLI process when the worker cannot start (data waits in the outbox).

## Decisions

### D1. End-of-execution pipeline

```mermaid
flowchart TD
  R[/recorder: spans, logs, events, audit/] --> P1[P: sampling decision taken at command start]
  P1 --> P2[P: filter by opt-out: usage dropped if disabled; audit kept if auditAlwaysOn]
  P2 --> D1{anything left?}
  D1 -- no --> O0[/exit/]
  D1 -- yes --> P3[P: sanitize records]
  P3 --> P4[P: serialize JSONL lines]
  P4 --> E1[E: enforce size bound: delete oldest files]
  E1 --> E2[E: write outbox/ts-pid.jsonl via tmp + rename]
  E2 -- fails --> W[warning with --verbose only]
  E2 --> D2{worker lock free?}
  D2 -- yes --> E3[E: spawn detached worker, unref]
  D2 -- no --> O1[/exit/]
  E3 --> O1
```

The write runs in the `cli` exit path after the result is written to stdout/stderr, so it never delays visible output. It is synchronous and bounded by the outbox limit.

### D2. Worker

`engine/src/adapters/outbound/telemetry-worker-entry.ts` (published as `@modular-cli/engine/telemetry-worker`; it lives under `adapters/` because the engine test forbids `process` elsewhere), started as `node <worker entry> <cli home> <endpoint>` with `detached: true`, `stdio: 'ignore'`, `unref()`. It takes the `telemetry-worker` lock (pid-based staleness as in `addon-lifecycle`), loops: pick oldest file → map to OTLP/HTTP JSON (`/v1/traces`, `/v1/logs`) → POST with timeout 10 s → on 2xx delete; on failure exponential backoff (1 s → 60 s) within a 2-minute budget, then exit leaving files. Malformed lines are dropped with a counter. The mapping is pure (`domain/telemetry/otlp-mapping.ts`).

- *Alternative:* OpenTelemetry SDK exporters inside the worker. Kept as a fallback (ADR 0005); the JSON mapping is small and avoids loading the SDK.

### D3. Sanitizer

Pure `domain/telemetry/sanitize.ts`, applied to span names, attribute values (strings, recursively in arrays), event attributes and log messages and metadata. Patterns: email, `Bearer <token>`, JWT (`eyJ…\.…\.…`), key names matching `/(token|secret|password|passwd|key|authorization|cookie)/i` (value redacted), absolute home path → `~`, URL query string and fragment removed. Secret config values are known at run time (from the addon's `configFields`) and replaced by exact match. Property-tested.

### D4. `fetch` instrumentation and propagation

Subscribe at boot (cheap, built-in) to `undici:request:create`, `undici:request:headers`, `undici:request:error` (names and payloads confirmed by the spike in task 1.1 against Node 26). On `create`: start a client span under the active `AsyncLocalStorage` span; if the request host matches `propagationTargets` and no `traceparent` header exists, add `traceparent` (`00-<trace>-<client span>-<flags>`) and `tracestate` if the execution has one. On `headers`/`error`: end the span with status. Host matching is exact hostname (with port when not default), pure and property-tested (no injection outside targets). If the spike shows header injection is not possible through `create`, the fallback is wrapping `globalThis.fetch` at boot with the same logic.

**Spike outcome (task 1.1, Node 26.15.0):** the channels work, so no `fetch` wrapper is needed. `undici:request:create` publishes `{ request }` with `origin`, `method`, `path` and `addHeader(name, value)`; a header added there reaches the server. `undici:request:headers` publishes `{ request, response }` with `response.statusCode`; `undici:request:error` publishes `{ request, error }` for connection failures (`error.code`, e.g. `ECONNREFUSED`) and caller aborts. Events of one request share the same `request` object, so a `WeakMap<request, span>` correlates them. `path` includes the query string and must be stripped before recording. Pinned by `engine/src/adapters/outbound/fetch-channels.contract.test.ts`, which runs on every runtime bump.

### D5. Opt-out and audit

Audit events are the events named `security.*`, `addon.throw_violation` and `command.unhandled_crash`. They are recorded with `trackImmediate` semantics in memory and persisted even when the usage stream is disabled, if `auditAlwaysOn`. `config-manager`'s `config show` reads the policy flag and prints the notice (REQ-TEL-04).

### D6. Local collectors

`server/otel/gateway.yaml`: OTLP HTTP receiver on `4318`, batch processor, OTLP exporter to `datadog-emu:4318`. `server/otel/datadog-emu.yaml`: OTLP receiver, `debug` exporter and `file` exporter to `/data/traces.json` and `/data/logs.json` on a mounted volume (`server/.data/otel/`, gitignored). The gateway is published on host port `44318` (container `4318`), following the `4xxxx` host-port convention of every service in the compose file (mock IdP `48085`, Devin stub `48086`, Verdaccio `48873`, gateway `44318`), chosen to avoid clashes with other local projects; development and test policies point `telemetry.endpoint` to `http://localhost:44318`. The `datadog-emu` service runs as the host user (`OTEL_UID`/`OTEL_GID`, set by `task otel:up`) so the files in `server/.data/otel/` stay removable.

### D7. Stub service for propagation

The devin stub from `auth-broker` records the received `traceparent` per request and is a propagation target in the development and test policies. The acceptance steps read the records over HTTP (`GET /_requests`, reset with `DELETE`) instead of a JSON file: the stub runs in a container as root, so a file on a bind mount would be root-owned on the host.

## Failure mapping

Telemetry never changes a command's outcome. Failures are diagnostics only:

| Failure | Effect | Visible |
| :--- | :--- | :--- |
| Outbox not writable | records dropped for this execution | warning with `--verbose` |
| Outbox over limit | oldest files deleted, count recorded | `--debug-telemetry` |
| Worker cannot spawn | data stays in outbox | warning with `--verbose` |
| Collector unreachable / non-2xx | retry with backoff, then exit; files kept | none (worker has no stdio) |
| Malformed outbox line | line dropped, counter exported | exported counter |
| Invalid `telemetry` policy section | `INTERNAL/INVALID_POLICY` at boot (exit 1) | error |

## Lazy-loading impact

Boot adds only `node:diagnostics_channel` subscriptions (built-in). Sanitizer, serializer and outbox writer load at exit only when there is something to write. The worker is a separate entry never loaded by the CLI process.

## Test strategy

- **Unit / property:** sanitizer (total; no pattern survives), opt-out/audit filter, sampling decision, size-bound selection, OTLP mapping (ids, parents, times, status), host matching (no injection outside targets), `traceparent` formatting and flags.
- **Integration:** outbox write atomicity and bound; worker lock (two spawns, one runs); worker retry against a fake collector returning 503 then 200; deletion only after 2xx; spike-derived tests for the `undici` channels (client span, injection, existing header kept, error status).
- **Acceptance (PT-BR, compose with both collectors and the stub):** `telemetria-ponta-a-ponta.feature` (trace with command, addon and client spans arrives in `traces.json`), `propagacao.feature` (stub receives the same trace id; third-party host receives no header), `opt-out-e-auditoria.feature` (no file when disabled; audit only when `auditAlwaysOn`; `config show` notice), `sanitizacao.feature` (token in log arrives redacted).

## Risks / Trade-offs

- [`undici` diagnostics channel names or mutability change between Node versions] → spike against the pinned Node; fallback to wrapping `globalThis.fetch`; contract tests run on every runtime bump.
- [Addons using `node:http` directly are not instrumented] → documented; `fetch` and `auth.fetch` are the supported paths.
- [Audit events sent despite opt-out] → policy-controlled, disclosed by `config show` and docs.
- [Worker left running on shutdown or sleep] → time budget and lock staleness.
- [Sanitizer false negatives] → conservative patterns plus key-name redaction; property tests; secret config values redacted by exact match.

## Migration Plan

New files only. Existing development CLI homes get `outbox/` on the first run after this change.
