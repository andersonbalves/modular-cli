# Addon lifecycle flows (`application/addons/`)

Orchestrates staged addon installation, update, uninstall, rollback, journal recovery and administration writes.

## Flows

- [flows/install/](./flows/install/README.md) — installation entry of the administration port (prepare, register the handle, single-call commit).
- [flows/prepare/](./flows/prepare/README.md) — validates install specs, checks policy gates, takes the `addons` lock, resolves versions, stages a generation and inspects the manifest.
- [flows/commit/](./flows/commit/README.md) — receives handle ownership, evaluates consent, writes the commit journal, promotes the staged generation, applies state/cache/secrets and runs allowlisted `npm rebuild`.
- [flows/addon-update/](./flows/addon-update/README.md) — stages an atomic update for one or all installed registry addons.
- [flows/rollback/](./flows/rollback/README.md) — restores `addons/current`, `state-before.json` and manifest cache to the previous generation.
- [flows/uninstall/](./flows/uninstall/README.md) — stages addon removal and deletes state, cache and secrets under total lock order.

Ownership of the prepared handle across prepare and commit: [ADR 0003](../../../../../docs/adr/0003-prepared-operation-ownership.md).

## Traceability

| Requirement | Code | Evidence |
| :--- | :--- | :--- |
| `REQ-INST-01` | `addon-manager/domain/install-spec.ts` | `install-spec.test.ts` |
| `REQ-INST-02` | `prepare.flow.ts` | `prepare-commit.flow.int.test.ts` |
| `REQ-INST-03` | `domain/install/pick-version.ts`, `prepare.flow.ts` | `pick-version.test.ts`, `prepare-commit.flow.int.test.ts` |
| `REQ-INST-04` | `generations-fs.ts`, `journal-recovery.ts`, `prepare.flow.ts`, `commit.flow.ts` | `generations-fs.test.ts`, `journal-recovery.test.ts` |
| `REQ-INST-05` | `adapters/outbound/inspection/manifest-inspector.ts` | `manifest-inspector.test.ts` |
| `REQ-INST-06` | `commit.flow.ts` | `prepare-commit.flow.int.test.ts` |
| `REQ-INST-07` | `domain/install/decide-consent.ts`, `commit.flow.ts` | `decide-consent.test.ts`, `prepare-commit.flow.int.test.ts` |
| `REQ-INST-08` | `journal-recovery.ts`, `commit.flow.ts` | `journal-recovery.test.ts` |
| `REQ-INST-09` | `addon-update.flow.ts` | `lifecycle-ops.int.test.ts` |
| `REQ-INST-10` | `uninstall.flow.ts` | `lifecycle-ops.int.test.ts` |
| `REQ-INST-11` | `rollback.flow.ts` | `lifecycle-ops.int.test.ts` |
| `REQ-INST-12` | `adapters/outbound/filesystem/lock-file.ts`, `journal-recovery.ts`, `boot.flow.ts` | `lock-file.test.ts`, `journal-recovery.test.ts` |
| `REQ-INST-13/14` | `adapters/outbound/registry/npm-client.ts`, `prepare.flow.ts` | `npm-client.test.ts` |
| `REQ-MOD-06` | `domain/install/prepared-handle.ts`, `prepared-handles.ts`, `addon-admin.ts`, `abort-prepared.ts`, `commit.flow.ts` | `prepared-handle.test.ts`, `module-writes.int.test.ts` |
| `REQ-ADM-02/03` | `admin-writes.ts` | `admin-writes.test.ts` |
