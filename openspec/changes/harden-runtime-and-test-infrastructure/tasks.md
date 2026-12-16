# Tasks

## 1. Handle ownership

- [x] 1.1 REQ-MOD-06 — Extend module-writes.test.ts first with failing concurrent commits, foreign abort, unavailable loader and repeated owner cleanup for install and update. Assert one release and immutable active files.
- [x] 1.2 REQ-MOD-06 — Implement and property-test synchronous ownership transitions. Verify only one contender can claim an open handle.
- [x] 1.3 REQ-MOD-06 — Retain prepared dependencies and independent cleanup in the registry. Inject setup failure, verify typed errors and acquire the same OS lock again in a temporary CLI home.
- [x] 1.4 REQ-MOD-06 — Exercise existing journal boundary tests and a failed rebuild after pointer switch. Verify recovery and rollback remain possible. Update commit.flow.mmd and its README mapping.

## 2. Scenario processes

- [ ] 2.1 REQ-DEV-10 — Add failing harness cases with real children for split and late markers, exit 2, missing executable, timeout, repeated SIGINT and a failing concurrent sibling. Include a secret canary.
- [ ] 2.2 REQ-DEV-10 — Implement terminal-state observation and bounded redaction. Verify every waiter settles once, no canary escapes and the original cause survives.
- [ ] 2.3 REQ-DEV-10 — Register every launch including given.ts and install.ts in CliWorld. Verify disposal awaits every close before deleting directories and document teardown in acceptance/AGENTS.md.

## 3. Compiler coverage

- [ ] 3.1 REQ-GATE-10 — Stage failing type fixtures for package tests, nested modules, TSX and steps. Verify exclusion from production build separately.
- [ ] 3.2 REQ-GATE-10 — Extend noEmit inputs and wire the acceptance project into typecheck. Correct exposed errors without exclusions. Check tsc --listFilesOnly for each project, hook parity and built package contents.
- [ ] 3.3 REQ-GATE-10 — Reconcile the flow.mmd and README evidence with the implementation, update the glossary where terms changed, record the ADR on resource ownership across prepare and commit and update docs/ROADMAP.md. Verify links and requirement IDs.

## 4. Integration checks

- [ ] 4.1 REQ-MOD-06, REQ-DEV-10, REQ-GATE-10 — Run pnpm run check and pnpm run build in app/core. Record commands, versions and results including openspec validate harden-runtime-and-test-infrastructure --strict.
- [ ] 4.2 REQ-MOD-06, REQ-DEV-10, REQ-GATE-10 — Run built CLI acceptance with pnpm --filter modular-cli-acceptance run test from app/core against disposable services. Record concurrent install and cancellation results.
