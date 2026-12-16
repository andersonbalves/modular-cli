# Spec Delta

## ADDED Requirements

### Requirement: Documentation build inputs (REQ-DEV-11)
The repository SHALL install the private docs project during setup and regenerate all terminal examples from versioned scenarios on every site build.

#### Scenario: Clean build
- **WHEN** the developer builds documentation after setup without previous captures
- **THEN** the static output includes freshly validated recordings, reference and local assets
- **AND** rebuilding after a CLI output change uses the new output or fails its expectations

#### Scenario: Invalid or unsafe capture
- **WHEN** a scenario requests an unauthorized command, emits private data or exceeds its deadline
- **THEN** the run fails with a bounded redacted diagnostic and publishes no partial output

#### Scenario: Concurrent runs and interruption
- **WHEN** two captures run concurrently and one is interrupted
- **THEN** the interrupted run terminates its children and cleans its temporary state without disturbing the other capture

## MODIFIED Requirements

### Requirement: REQ-DEV-08 Development CLI home
Every repository task running the CLI SHALL use the repository's `.user/.modular-cli` except documentation captures, which MUST use fresh temporary homes per scenario. Neither mode SHALL use the developer's real `~/.modular-cli`.

#### Scenario: Development run uses the repository home
- **WHEN** a developer runs the CLI through a repository task outside documentation capture
- **THEN** the CLI process receives `MODULAR_CLI_HOME` pointing to `<repo>/.user/.modular-cli`

#### Scenario: Generated state is not committed
- **WHEN** a development run creates files under `.user/.modular-cli` other than the tracked sample configuration
- **THEN** those files are ignored by Git

#### Scenario: Isolated capture
- **WHEN** documentation runs a scenario
- **THEN** neither the developer's home nor the repository CLI home supplies configuration, credentials or installed Addons

### Requirement: REQ-DEV-09 Aggregate check
The repository SHALL provide one command that checks api, core, addons-examples and docs in that order, including scenario verification, and fails if any check fails.

#### Scenario: One project fails
- **WHEN** the aggregate check runs and the core project's check fails
- **THEN** the command exits with a non-zero code
- **AND** the output names the core project as failing
