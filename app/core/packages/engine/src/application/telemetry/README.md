# Flush telemetry

End-of-execution pipeline: turns what the recorder holds into one sanitized, size-bounded JSONL file in `outbox/`. It does no network I/O and never changes a command's outcome. A detached worker (see `telemetry-worker`) exports the files later.

- Spec: `openspec/changes/observability/specs/telemetry-pipeline` (merged into `openspec/specs/` on archive)
- Flow: [flush-telemetry.flow.mmd](flush-telemetry.flow.mmd)
- Called by: the `cli` shell (`createCli`), after the result is written to stdout/stderr
- Acceptance features: `app/core/acceptance/features/{telemetria-ponta-a-ponta,opt-out-e-auditoria,sanitizacao}.feature`

## External contract

| Condition | Result |
|---|---|
| Nothing left after sampling and opt-out | no file |
| Records to persist | one new file `outbox/<epoch ms, 13 digits>-<pid>.jsonl`, mode `0600`, written atomically |
| Outbox would exceed `telemetry.outboxMaxBytes` | oldest files deleted first; the new file's `meta` record carries `droppedFiles` |
| One execution larger than the limit | not written; old files deleted; warning with `--verbose` |
| Outbox not writable / unexpected failure | `FlushResult.failed`; exit code and output unchanged; warning with `--verbose` only |

## Traceability

| Requirement | Flow path | Evidence |
|---|---|---|
| REQ-TEL-01 | E2 | `flush-telemetry.flow.test.ts`, `outbox-fs.test.ts`, `create-cli.test.ts` |
| REQ-TEL-02 | P5 → E1 | `outbox-bound.test.ts`, `flush-telemetry.flow.test.ts` (size bound) |
| REQ-TEL-03 | P3 | `sanitize.test.ts`, `flush-telemetry.flow.test.ts` |
| REQ-TEL-04 | P2 | `select-records.test.ts`, `flush-telemetry.flow.test.ts` |
| REQ-TEL-05 | P1, P2 | `select-records.test.ts`, `recorder.test.ts` (one draw per run) |

## Local decisions

- Only `recorder.audit(...)` records are audit events; an addon calling `track("security.x")` produces a usage event, so it cannot forge or smuggle an audit event past the opt-out.
- The sampling draw is made once per run by the recorder (`sampleUnit()`), so the persisted data and the `traceparent` flags of outgoing requests agree.
- Usage events recorded inside a span travel with the span; only events outside any span get their own `event` record.
- Old files are deleted before the new one is written, so the bound holds at every instant; the size used for planning leaves a few bytes of slack for the `droppedFiles` digits.
