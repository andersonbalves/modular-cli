# Tasks

Projects: `app/core`, `server/`. Each task starts with the failing test it names.

## 1. Spike and local collectors

- [ ] 1.1 Spike D4: on the pinned Node, write tests subscribing to `undici:request:create`/`headers`/`error` for global `fetch`, asserting a header can be added at `create` and status/error are observable; record the outcome (channels or `fetch` wrapper fallback) in this change and in root ADR 0005
- [ ] 1.2 D6: add the gateway and emulated Datadog collectors to `server/compose.yaml` with configs in `server/otel/`; integration test posting an OTLP trace to the gateway and reading it from `server/.data/otel/traces.json`; add `task otel:up`/`otel:down`

## 2. Policy

- [ ] 2.1 REQ-POL-02 (modified): failing decoder tests for `telemetry` (endpoint URL, targets, limit, `sampleRate` range, `auditAlwaysOn`) and the ignored `cli.telemetry.endpoint` key; implement; add the section to embedded, development and test policies

## 3. Engine domain

- [ ] 3.1 REQ-TEL-03: failing unit and property tests for the sanitizer (D3); implement `sanitize.ts`
- [ ] 3.2 REQ-TEL-04/05: failing tests for the opt-out/audit filter and sampling (audit never dropped); implement
- [ ] 3.3 REQ-TEL-02: failing tests for size-bound file selection; implement
- [ ] 3.4 REQ-TEL-07: failing tests for OTLP JSON mapping (resource attributes, ids, parent ids, times, status, events, logs correlated to spans); implement `otlp-mapping.ts`
- [ ] 3.5 REQ-PROP-02/03: failing property test (no injection outside targets) and unit tests for `traceparent` format and flags; implement

## 4. Engine adapters

- [ ] 4.1 REQ-TEL-01/02: write the end-of-execution `flow.mmd` + README from D1; failing integration tests (one file per execution, atomic, bound enforced, unwritable outbox only warns with `--verbose`); implement the outbox writer and wire it into the `cli` exit path after output
- [ ] 4.2 REQ-PROP-01/02: failing integration tests (client span for addon `fetch` and `auth.fetch`, error status, `traceparent` only for targets, existing header kept); implement the `diagnostics_channel` hooks (or fallback per 1.1)
- [ ] 4.3 REQ-TEL-06: failing integration tests (command does not wait for a slow collector; single worker; retry 503→200; delete only after 2xx; budget exit leaves files); implement the worker entry and the detached spawn

## 5. CLI and modules

- [ ] 5.1 REQ-TEL-08: failing tests for `--debug-telemetry` (sanitized records on stderr; `--json` stdout unchanged); implement the global flag
- [ ] 5.2 REQ-TEL-04: failing test for the `config show` audit notice; implement in `config-manager`

## 6. Acceptance

- [ ] 6.1 Extend the devin stub to record received `traceparent` (D7); write `telemetria-ponta-a-ponta.feature`, `propagacao.feature`, `opt-out-e-auditoria.feature`, `sanitizacao.feature` (PT-BR, tagged `@REQ-TEL-NN`/`@REQ-PROP-NN`) and make them pass with registry, mock IdP, collectors and stub up

## 7. Documentation, ADRs and roadmap

- [ ] 7.1 Check root ADRs 0005 and 0006, updated with this change, against the implementation and the spike outcome; add `GLOSSARY.md` terms (*Audit event*, *Sample rate*)
- [ ] 7.2 Write the PT-BR observability guide in `docs/` (what is collected, sanitization, opt-out and audit, local collectors, how to inspect `traces.json`)
- [ ] 7.3 Update `ROADMAP.md`: `observability` status

## 8. Gates

- [ ] 8.1 Run `task check` in `app/core` and the acceptance suite with the whole compose up; record the exact commands and results in this change

## Workflow follow-up

- Run `openspec validate observability --strict` before applying.
- Archive after `engine-host` and `auth-broker` are archived (the `addon-policy` MODIFIED delta includes the `identity` section from `auth-broker`).
