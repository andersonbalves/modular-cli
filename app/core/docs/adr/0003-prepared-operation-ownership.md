# 0003. Ownership of a prepared operation across prepare and commit

- Status: accepted
- Date: 2026-12-16

## Context

`prepare` returns a handle that holds the `addons` lock and a staged generation until the module asks for `commit` or `abort` (REQ-MOD-05). The registry used to mark the handle as committed before importing the commit flow, and even `abort` needed that import. A module that failed to load left the lock held and the staging on disk until the process ended.

## Decision

1. **The registry owns the resources until the commit flow is loaded.** From that point only `commitPrepared` releases or recovers them, so the journal stays authoritative after a partial write.
2. **Ownership is a synchronous transition.** `reserve` (`engine/domain/install/prepared-handle.ts`) moves a handle from `open` to `committing` or `finalized` before any `await`; only one contender can claim it.
3. **Cleanup is secured before acquiring.** `prepare` resolves the dependencies and the cleanup module (`application/addons/abort-prepared.ts`) before it takes the lock, and the handle retains both. `commit` never resolves them again.
4. **Cleanup runs once and never masks the first cause.** Repeated `abort` and end-of-command cleanup await the same run; a failed cleanup step is listed in `details.cleanupFailures` of the error that triggered it.

## Consequences

- A setup failure resolves as `INTERNAL/UNEXPECTED_FAILURE` with the lock immediately reusable.
- `prepare` loads one more small module, only when an addon is being installed or updated.
- A cleanup failure during `abort` or command teardown is not reported; the operating system releases the lock when the process exits.

## Alternatives considered

- **Consume the handle only after the commit flow loads.** Rejected: two commits could both pass the check.
- **Let `commitPrepared` own cleanup from `prepare` on.** Rejected: it keeps cleanup dependent on the module whose loading can fail.
