# Design

## Context

- ADR 0011 defines `application/<domain>/flows/<flow>/` with `flow.ts`, `flow.mmd`, `README.md`; only `addons/flows/install` follows it. `scripts/boundaries.ts` (copied into each project) hardcodes `flow.ts` and `flow.mmd`.
- `composition-lazy-adapters` covers `application/addons/flows/`. `update`, `rollback` and `uninstall` import `adapters/outbound/` by value.
- The engine exports `./telemetry-worker` from a compiled path under `adapters/outbound/`.

## Goals / Non-Goals

**Goals:** unambiguous names, folders by capability, no behavior change.

**Non-Goals:** splitting or merging modules, changing ports, barrels for the new folders.

## Decisions

### 1. Names

`<name>` is unique within the project. The two `update` flows become `addon-update` and `self-update`; `diagnostics/query` becomes `diagnostics-query`; `telemetry` uses `flush-telemetry`; `self/flows/bootstrap` uses `self-bootstrap`. Already unique names (`login`, `refresh`, `boot`, `run-command`, `prepare`, `commit`, `rollback`, `uninstall`) stay. A diagram has the name of the flow source beside it. `README.md` and `index.ts` stay: tools rely on them.

Alternative: always `<domain>-<action>`. Rejected: renames files that are already unambiguous.

### 2. Addon flows

```text
application/addons/
  flows/{install,prepare,commit,addon-update,rollback,uninstall}/
  addon-admin, admin-writes, journal-recovery, prepared-handles,
  unexpected-failure, abort-prepared        (support, not flows)
```

The `install` flow keeps its directory and renames its files to `install.flow.*`.

### 3. Composition scope is listed, not inherited

The rule pattern changes from `application/addons/flows/` to the flows already under it (`install`, `prepare`, `commit`), so moving `addon-update`, `rollback` and `uninstall` does not turn a move into a refactor. This keeps the current enforcement exactly. Alternative: inject their adapters now. Rejected: changes behavior-bearing code in a mechanical change.

### 4. Navigation check

A migrated flow directory requires exactly one `*.flow.ts`, a `*.flow.mmd` of the same name and a `README.md` that links the diagram and a test. All six addon flows are listed in `migratedFlows`.

### 5. Outbound groups

| Folder | Files (with their tests) |
|---|---|
| `auth/` | auth-broker, auth-browser, auth-lock, auth-loopback, lazy-auth-broker, session-port, token-store |
| `telemetry/` | fetch-instrumentation, fetch-channels contract test, outbox-fs, recorder, stderr-logger, telemetry-worker, -entry, -main, -spawn |
| `self/` | installation-port, self-install-fs, self-retention, self-version-read, versions-fs, uninstall-cli, path-integration, windows-path, shims test |
| root | config-port, shared-instance-hooks |

### 6. Gate pipeline

```mermaid
flowchart TD
  A[E: list files under packages] --> B[P: classify flow and handler names]
  B --> C{D: generic or duplicated?}
  C -- no --> D[E: exit 0]
  C -- yes --> F[F: print paths, exit 1]
```

The classification is a pure function in `scripts/boundaries.ts` (tooling layer); listing files is its shell. Failure mapping: naming finding -> no `CliError` (developer tool) -> exit 1 -> `error flow-naming: <path> (<expected form>)`; no `--json` form.

### 7. Lazy loading, contracts, dependency rules

Nothing changes at boot or on demand. Lazy `import()` targets move with the files. No public contract or dependency rule changes. No Flow-First FCIS exception.

### 8. Test strategy

Existing tests are the safety net: they move with their sources and must pass unchanged except for import paths. New gate tests cover REQ-GATE-17 and the navigation check. Integration: the built-binary acceptance suite and the module-load gate prove that lazy imports and the telemetry worker still resolve. No new Gherkin scenario (no user-visible behavior) and no property test.

## Risks / Trade-offs

- [A compiled path is referenced as a string and fails only at runtime] -> search for moved basenames, run the built binary and acceptance suite.
- [`git log` loses history on moved files] -> move with `git mv`, commit moves separately from content edits.
- [Moved files fall out of an enforced evidence scope or coverage exclusion] -> update the configs in the same commit and compare the evidence counts before and after.
- [Conflicts with branches in flight] -> merge this change before starting other work on these folders.
