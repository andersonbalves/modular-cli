# Run command / stage 2

Runs one selected command: imports only that source's manifest module, builds the addon context with real ports and turns whatever the addon does (return, throw, reject, wrong shape, cancellation) into a contract-conforming outcome. Rendering and exit are the shell's job (`cli`).

- Spec: `openspec/changes/engine-host/specs/{addon-execution,addon-discovery,module-contract,command-dispatch}` (merged into `openspec/specs/` on archive)
- Flow: [run-command.flow.mmd](run-command.flow.mmd)
- Acceptance features: `app/core/acceptance/features/{rede-de-seguranca,politica-e-permissoes,cancelamento}.feature`

## External contract

| Condition | Result |
|---|---|
| Manifest cannot be imported, or no longer declares the path | `INTERNAL/ADDON_LOAD_FAILED` (source = addon), the cache entry is invalidated, exit 1 |
| Addon section fails its schema | `VALIDATION/INVALID_ADDON_SETTINGS`, exit 2 |
| Handler throws, rejects, or returns a non-`Result` / non-`CliError` | `INTERNAL/UNEXPECTED_FAILURE` (redacted), audit event, exit 1 |
| Handler returns blocks outside the vocabulary | `INTERNAL/INVALID_ADDON_OUTPUT` (source = addon), nothing written, exit 1 |
| Command has only `loadTui` and the TUI cannot open (`--json`, `--no-tui`, CI, no TTY) | `VALIDATION/TUI_REQUIRED`, exit 2 |
| Cancelled by the first SIGINT | `CANCELLED/OPERATION_CANCELLED`, exit 130, never a success |
| Success | `RunOutcome` with the addon's `HeadlessOutput`, or the TUI exit code |

## Traceability

| Requirement | Flow path | Evidence |
|---|---|---|
| REQ-DISC-06 | E1 → P0 → F1 | `run-command.flow.int.test.ts` (path gone, import fails, entry invalidated) |
| REQ-EXEC-01 | E3 | `run-command.flow.int.test.ts` (scoped identity), `admin-reads.int.test.ts` |
| REQ-EXEC-02 | E5 → F3 | `load-settings.test.ts`, `config-port.test.ts`, `run-command.flow.int.test.ts` |
| REQ-EXEC-03/04 | E3 | `recorder.test.ts`, `run-command.flow.int.test.ts` (command span) |
| REQ-EXEC-05 | E3 | `auth-broker.test.ts`, `audience.test.ts` |
| REQ-EXEC-06 | E3 → F2 → P2 | `normalize-outcome.test.ts`, `run-command.flow.int.test.ts` |
| REQ-POL-05 | E3 | `recorder.test.ts`, `run-command.flow.int.test.ts` (one event per denied variable) |
| REQ-MOD-01 | E3 | `run-command.flow.int.test.ts` (module vs addon vs impersonator) |
| REQ-CMD-05 | P1 → D1 | `run-command.flow.int.test.ts` (mode, view-only command is `TUI_REQUIRED`) |
| REQ-PRES-03 | E3 → P2 | `run-command.flow.int.test.ts` (unknown block is `INVALID_ADDON_OUTPUT`) |
| REQ-PRES-06, REQ-PORT-10 | E3 | `run-command.flow.int.test.ts` (handler gets `ui`, view does not, session closed before the outcome, a failing ui host never changes it) |
| REQ-CMD-09 | D3 → F4 | `run-command.flow.int.test.ts` (abort) |

## Local decisions

- `AddonContext` in `sdk` has no abort signal. The host adds `signal: AbortSignal` to the context object at run time (`HostContext`); addons written in JS or with a cast can use it, and the host waits for the command to settle after the first SIGINT. A typed `signal` in the public contract belongs to a later `sdk` change.
- `ConfigField.secret` is not part of the validated SDK type either; the host reads the flag from the raw imported manifest when it builds the cache entry (`secretFlagsOf`).
- A `loadHeadless`/`loadTui` failure is a crash of the addon (`UNEXPECTED_FAILURE`), not `ADDON_LOAD_FAILED`, which is reserved for the manifest module.
- Audit events are recorded in memory by the recorder; the end-of-execution flow (`application/telemetry`) persists them.
- For the duration of the command, `installFetchInstrumentation` subscribes to the `undici:request:*` channels: every global `fetch` (host, `auth.fetch`, addon) is a client span under the active span, and `traceparent` is added only for the policy's `propagationTargets` (REQ-PROP-01..03; evidence: `fetch-instrumentation.test.ts`, `run-command.flow.int.test.ts`). Addons using `node:http` directly are not instrumented.
