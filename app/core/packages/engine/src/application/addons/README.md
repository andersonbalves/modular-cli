# Addon lifecycle flows (`application/addons/`)

Orchestrates staged addon installation, update, uninstall, rollback, journal recovery and administration writes.

## Flows

- [flows/install/](./flows/install/README.md) — flow-first pilot: the installation entry of the administration port (prepare, register the handle, single-call commit), with its own diagram and traceability.
- [prepare.flow.mmd](./flows/prepare/prepare.flow.mmd) — validates install specs, checks pre-npm and post-staging policy gates, acquires the `addons` OS lock (replaying any pending journal first), resolves compatible versions, stages a new generation with `--ignore-scripts`, inspects the manifest in a child process, and returns a single-use prepared handle with permission previews.
- [commit.flow.mmd](./flows/commit/commit.flow.mmd) — starts with the ownership transfer of the prepared handle (`prepared-handles.ts`, driven by `addon-admin.ts`): the registry owns cleanup (`abort-prepared.ts`) until the commit flow is loaded. The flow then evaluates consent, writes the atomic commit journal (`locks/addons.journal`), commits the staged generation and `addons/current` pointer, applies state, manifest cache and secret deletions idempotently, deletes the journal, runs post-commit `npm rebuild` for official allowlisted `installScripts`, and garbage-collects unleased generations older than the rollback target.

Ownership of the prepared handle across prepare and commit: [ADR 0003](../../../../../docs/adr/0003-prepared-operation-ownership.md).

## Traceability

| Requirement | Code | Evidence |
| :--- | :--- | :--- |
| `REQ-INST-01` | `addon-manager/domain/install-spec.ts` | `install-spec.test.ts` |
| `REQ-INST-02` | `prepare.flow.ts` | `prepare-commit.flow.test.ts` |
| `REQ-INST-03` | `domain/install/pick-version.ts`, `prepare.flow.ts` | `pick-version.test.ts`, `prepare-commit.flow.test.ts` |
| `REQ-INST-04` | `generations-fs.ts`, `journal-recovery.ts`, `prepare.flow.ts`, `commit.flow.ts` | `generations-fs.test.ts`, `journal-recovery.test.ts` |
| `REQ-INST-05` | `adapters/outbound/inspection/manifest-inspector.ts` | `manifest-inspector.test.ts` |
| `REQ-INST-06` | `commit.flow.ts` | `prepare-commit.flow.test.ts` |
| `REQ-INST-07` | `domain/install/decide-consent.ts`, `commit.flow.ts` | `decide-consent.test.ts`, `prepare-commit.flow.test.ts` |
| `REQ-INST-08` | `journal-recovery.ts`, `commit.flow.ts` | `journal-recovery.test.ts` |
| `REQ-INST-09` | `addon-update.flow.ts` | `lifecycle-ops.test.ts` |
| `REQ-INST-10` | `uninstall.flow.ts` | `lifecycle-ops.test.ts` |
| `REQ-INST-11` | `rollback.flow.ts` | `lifecycle-ops.test.ts` |
| `REQ-INST-12` | `adapters/outbound/filesystem/lock-file.ts`, `journal-recovery.ts`, `boot.flow.ts` | `lock-file.test.ts`, `journal-recovery.test.ts` |
| `REQ-INST-13/14` | `adapters/outbound/registry/npm-client.ts`, `prepare.flow.ts` | `npm-client.test.ts` |
| `REQ-MOD-06` | `domain/install/prepared-handle.ts`, `prepared-handles.ts`, `addon-admin.ts`, `abort-prepared.ts`, `commit.flow.ts` | `prepared-handle.test.ts`, `module-writes.test.ts` |
| `REQ-ADM-02/03` | `admin-writes.ts` | `admin-writes.test.ts` |
