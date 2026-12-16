# Design

## Context

The finally block in run-command already awaits cleanupOwner. The registry marks committed before loading commit.flow, and even abort imports that module. The step World tracks one child.

## Goals / Non-Goals

Keep lifecycle ownership explicit through failures and make test failures local to the scenario. Preserve the existing journal and OS lock protocol.

## Decisions

In engine/domain, reserve(entry, owner, event) -> Result<Transition, CliError> distinguishes open, committing and finalized. Reserve synchronously before any await. Delaying consumption admits a double commit. In application/admin-reads store the prepared dependencies and a cleanup closure resolved before acquiring resources for both install and update. Avoid re-resolving the inspector and npm client. A loader failure consumes the handle and awaits cleanup. Once commitPrepared takes ownership, only that flow can release or recover. Respect the journal even on pointer-write errors and retain installations after rebuild failure.

In acceptance/steps/support use a per-scenario set for every start, including given.ts and installed binaries. Model observe(buffer, event) -> pending | matched | failed. Drain stderr through close, settle spawn errors, detach settled waiters and retain terminal state for late callers. Bound sanitized diagnostics, omit raw args and env. Kill remaining children and await all settlements before rm. Extend core includes for test TS/TSX and add an acceptance noEmit project to the same typecheck script. A separate build configuration keeps test code private.

### Planned pipeline

```mermaid
flowchart TD
  A["P: Check owner and state"] --> B{"D: Reserve once"}
  B -->|rejected| F["F: Reject without touching resources"]
  B -->|commit| C["E: Load commit flow"]
  B -->|abort| X["E: Clean staging and release once"]
  C -->|loader failure| X
  X --> D["P: Return abort success or setup error"]
  C -->|loaded| J["E: Transfer ownership to commitPrepared"]
  J --> R["P: Preserve commit result and recovery state"]
```

### Failure mapping

| Condition | Code or surface | Exit | Human diagnostic |
| --- | --- | --- | --- |
| Invalid owner or reuse | CONFLICT/INVALID_PREPARED_OPERATION | 5 | Operação inválida |
| Setup failure | INTERNAL/UNEXPECTED_FAILURE | 1 | Falha ao confirmar |
| Rebuild | INTERNAL/INSTALL_SCRIPTS_FAILED | 1 | Use rollback |
| Child or type failure | tooling | nonzero | sanitized test or compiler diagnostic |

CLI failures use the v1 JSON error envelope with the same code and no raw cause. Tooling reports use their own process status outside CLI stdout.

### Boundaries and evidence

Generate owner and event sequences, inject loader failures in module-writes.test.ts, reacquire real temp-home locks, spawn short-lived Node children and compile negative fixtures. Exercise PT-BR concurrent installs and Ctrl+C under @REQ-INST-12 and @REQ-INST-14.

No public SDK changes. Preserve package boundaries and lazy boot. Development tooling stays outside shipped entry points. No FCIS exceptions.

## Risks / Trade-offs

Cleanup may mask the first cause → preserve it; when the commit loader fails, list secondary cleanup failures in `details.cleanupFailures`. Cleanup failures during abort or command teardown are not reported (ADR 0003 in app/core/docs/adr); the operating system releases the lock at process exit.

## Migration Plan

Land registry, harness and compiler groups separately. Revert each independently without altering persisted state.
