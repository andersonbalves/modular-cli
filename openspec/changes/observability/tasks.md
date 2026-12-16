# Tasks

Projects: `app/core`, `server/`. Each task starts with the failing test it names.

## 1. Spike and local collectors

- [x] 1.1 Spike D4: on the pinned Node, write tests subscribing to `undici:request:create`/`headers`/`error` for global `fetch`, asserting a header can be added at `create` and status/error are observable; record the outcome (channels or `fetch` wrapper fallback) in this change and in root ADR 0005
- [x] 1.2 D6: add the gateway and emulated Datadog collectors to `server/compose.yaml` with configs in `server/otel/`; integration test posting an OTLP trace to the gateway and reading it from `server/.data/otel/traces.json`; add `task otel:up`/`otel:down`

## 2. Policy

- [x] 2.1 REQ-POL-02 (modified): failing decoder tests for `telemetry` (endpoint URL, targets, limit, `sampleRate` range, `auditAlwaysOn`) and the ignored `cli.telemetry.endpoint` key; implement; add the section to embedded, development and test policies

## 3. Engine domain

- [x] 3.1 REQ-TEL-03: failing unit and property tests for the sanitizer (D3); implement `sanitize.ts`
- [x] 3.2 REQ-TEL-04/05: failing tests for the opt-out/audit filter and sampling (audit never dropped); implement
- [x] 3.3 REQ-TEL-02: failing tests for size-bound file selection; implement
- [x] 3.4 REQ-TEL-07: failing tests for OTLP JSON mapping (resource attributes, ids, parent ids, times, status, events, logs correlated to spans); implement `otlp-mapping.ts`
- [x] 3.5 REQ-PROP-02/03: failing property test (no injection outside targets) and unit tests for `traceparent` format and flags; implement

## 4. Engine adapters

- [x] 4.1 REQ-TEL-01/02: write the end-of-execution `flow.mmd` + README from D1; failing integration tests (one file per execution, atomic, bound enforced, unwritable outbox only warns with `--verbose`); implement the outbox writer and wire it into the `cli` exit path after output
- [x] 4.2 REQ-PROP-01/02: failing integration tests (client span for addon `fetch` and `auth.fetch`, error status, `traceparent` only for targets, existing header kept); implement the `diagnostics_channel` hooks (or fallback per 1.1)
- [x] 4.3 REQ-TEL-06: failing integration tests (command does not wait for a slow collector; single worker; retry 503→200; delete only after 2xx; budget exit leaves files); implement the worker entry and the detached spawn

## 5. CLI and modules

- [x] 5.1 REQ-TEL-08: failing tests for `--debug-telemetry` (sanitized records on stderr; `--json` stdout unchanged); implement the global flag
- [x] 5.2 REQ-TEL-04: failing test for the `config show` audit notice; implement in `config-manager`

## 6. Acceptance

- [x] 6.1 Extend the devin stub to record received `traceparent` (D7); write `telemetria-ponta-a-ponta.feature`, `propagacao.feature`, `opt-out-e-auditoria.feature`, `sanitizacao.feature` (PT-BR, tagged `@REQ-TEL-NN`/`@REQ-PROP-NN`) and make them pass with registry, mock IdP, collectors and stub up

## 7. Documentation, ADRs and roadmap

- [x] 7.1 Check root ADRs 0005 and 0006, updated with this change, against the implementation and the spike outcome; add `GLOSSARY.md` terms (*Audit event*, *Sample rate*)
- [x] 7.2 Write the PT-BR observability guide in `docs/` (what is collected, sanitization, opt-out and audit, local collectors, how to inspect `traces.json`)
- [x] 7.3 Update `ROADMAP.md`: `observability` status

## 8. Gates

- [x] 8.1 Run `task check` in `app/core` and the acceptance suite with the whole compose up; record the exact commands and results in this change

## Workflow follow-up

- Run `openspec validate observability --strict` before applying.
- Archive after `engine-host` and `auth-broker` are archived (the `addon-policy` MODIFIED delta includes the `identity` section from `auth-broker`).

## Verification record (task 8.1)

Environment: Node 26.15.0, `task registry:up` (Verdaccio, mock IdP, Devin stub recreated with the new code) and `task otel:up` (gateway and emulated Datadog) running.

- `cd app/core && task check` (format, lint, typecheck, boundaries, project refs, tests with coverage): green, 904 tests, lines 91.15% (thresholds 90 overall, 95 for `domain/`). One run failed once in `addon-manager` `InstallProgressView.test.tsx` ("confirms community consent on Enter…", an Ink input timing test this change does not touch); it passed 6 of 6 in isolation and in the next full `task check`.
- `task check` at the repository root (api, core, addons-examples): green.
- `task otel:test` (`node --test server/otel/otel-collectors.test.mjs`): 1 passed, a trace posted to the gateway reaches `server/.data/otel/traces.json`.
- `node --test app/core/acceptance/support/devin-stub.test.mjs`: 2 passed.
- `cd app/core && pnpm run build && cd acceptance && pnpm exec cucumber-js --format summary`: 105 scenarios, 800 steps, all passed, including the ten observability scenarios (`telemetria-ponta-a-ponta`, `propagacao`, `opt-out-e-auditoria`, `sanitizacao`).
- Manual check with the real built CLI (`task cli -- config show --json --debug-telemetry`): the trace id printed on stderr was found in `server/.data/otel/traces.json` seconds later, so the worker entry resolves through `@modular-cli/engine/telemetry-worker` in the real wiring.

## Implementation notes

- Gateway host port is `44318` (all compose host ports use the `4xxxx` range) and both collectors are in the compose profile `otel` (`task otel:up`), so `task registry:up` keeps starting only the original services.
- The worker entry lives in `engine/src/adapters/outbound/telemetry-worker-entry.ts`, exported as `@modular-cli/engine/telemetry-worker`.
- `PolicyView` (module-api) gained `telemetry.auditAlwaysOn`, read by `config show`.
- The sampling decision is one random draw per run (`Recorder.sampleUnit()`), shared by the outbox filter and the `traceparent` flags.


## Port standardization (4xxxx)

All compose host ports moved to the `4xxxx` range to avoid clashes with other local projects: mock IdP `58085`→`48085`, Devin stub `58086`→`48086`, Verdaccio `58873`→`48873`, OTLP gateway `54318`→`44318` (also applied to archived changes and ADRs, including the older bare `localhost:8085/8086/4873` mentions). Re-verified after recreating the compose services: `task check` at the root (exit 0), `task otel:test` and `server/auth-mock.test.mjs` passed, acceptance 105 scenarios / 800 steps passed.

## Verification notes

- `openspec-verify-change`: no critical issues. REQ-TEL-02 (outbox size bound) has no `@REQ-TEL-02` Gherkin scenario by design: it is covered by `domain/telemetry/outbox-bound.test.ts` and `application/telemetry/flush-telemetry.flow.test.ts`, since filling the outbox past its limit is not observable through the built binary in a reasonable acceptance run. Every other `REQ-TEL-*`/`REQ-PROP-*` requirement is tagged in the acceptance features.
