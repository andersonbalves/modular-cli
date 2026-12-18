# Spec Delta

## ADDED Requirements

### Requirement: REQ-GATE-19 Development links are never committed
A cross-project filesystem reference (`link:`, `file:`, `portal:` or a path leaving the project) in a manifest, workspace file or lockfile SHALL block the commit when staged, SHALL block the push when present in a pushed commit, and SHALL fail the project check in CI. The local project check SHALL only warn while a development link is recorded as active.

#### Scenario: Staged link
- **WHEN** a developer stages a `pnpm-workspace.yaml` containing a `link:` override to `app/api`
- **THEN** the commit is not created and the output names the file and the dependency

#### Scenario: Link left in a commit
- **WHEN** a commit that contains a development link is pushed after the commit hook was skipped
- **THEN** the push is blocked naming the commit's file and dependency

#### Scenario: Local check with an active link
- **WHEN** a development link is active and the developer runs the project check
- **THEN** it passes with a warning that names the active links

#### Scenario: CI is strict
- **WHEN** the project check runs with `CI` set and a link is present
- **THEN** it fails even if an active-link record exists
