# Boot / stage 1

Turns the process context (CLI home, policy, installed addons) into the command tree **without importing code from installed addons that are not stale**. The boot cost depends on the number of stale packages, not on the number of installed addons.

- Spec: `openspec/changes/engine-host/specs/{addon-discovery,cli-home,addon-policy,command-dispatch}` (merged into `openspec/specs/` on archive)
- Flow: [boot.flow.mmd](boot.flow.mmd)
- Acceptance features: `app/core/acceptance/features/{descoberta-de-addons,cache-de-manifestos,cli-home,politica-e-permissoes}.feature`

## External contract

| Condition | Result |
|---|---|
| CLI home cannot be created or written | `INTERNAL/CLI_HOME_UNAVAILABLE`, exit 1 |
| Policy source returns an invalid policy | `INTERNAL/INVALID_POLICY`, exit 1 |
| Unreadable or invalid `config.yaml`, state, secrets, cache, addon manifest | warning on stderr, boot continues |
| Success | `BootResult` (tree, sources, settings, warnings) |

## Traceability

| Requirement | Flow path | Evidence |
|---|---|---|
| REQ-HOME-01 | E1 → F1 | `fs-cli-home.int.test.ts` (unwritable home), `boot.flow.int.test.ts` |
| REQ-HOME-02/03/04/05 | E2 → P1 | `decode-*.test.ts`, `boot.flow.int.test.ts` (warnings) |
| REQ-HOME-06 | E4 | `fs-cli-home.int.test.ts` (concurrent writers, killed writer) |
| REQ-POL-01/02 | E2 → P2 → F2 | `validate-policy.test.ts`, `boot.flow.int.test.ts` |
| REQ-POL-03/04 | P7 | `compute-trust.test.ts`, `effective-permissions.test.ts`, `source.test.ts` |
| REQ-DISC-01 | P6 | `source.test.ts` |
| REQ-DISC-02/03 | P4 → E3 → P5 → E4 | `plan-cache.test.ts`, `refresh-manifest-cache.int.test.ts` |
| REQ-DISC-04/05 | P4, P5 | `refresh-manifest-cache.int.test.ts`, `boot.flow.int.test.ts` |
| REQ-DISC-07 | P3 | `reconcile-installed.test.ts`, `addon-home-reader.test.ts` |
| REQ-DISC-08 | P6 | `source.test.ts`, `dev-directories.test.ts`, `boot.flow.int.test.ts` |
| REQ-CMD-01 | P8 | `command-tree.test.ts`, `boot.flow.int.test.ts` |

## Local decisions

- Reads never take locks; the only write of stage 1 is `manifest-cache.json`, replaced atomically (REQ-HOME-06).
- An unreadable file degrades to a warning and the defaults: a damaged preference file must never stop the CLI.
- A failed cache write is a warning (`CACHE_WRITE_FAILED`); the entries still serve this run.
- Development directories are imported on every boot and never cached (D7).
- `MODULAR_CLI_REBUILD_CACHE=1` forces a rebuild of every entry (support escape hatch).
