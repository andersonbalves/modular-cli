# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-INST-07 Consent
Before commit, the user SHALL see the package, version, trust tier, origin, and declared versus effective permissions, including each executable it may start. In headless mode, a community addon SHALL require `--trust`, each environment variable to grant SHALL be listed in `--grant-env`, and each executable to grant SHALL be listed in `--grant-spawn`; otherwise the operation fails with `AUTH/CONSENT_REQUIRED` listing what was requested.

#### Scenario: Headless community without trust
- **WHEN** a community addon is installed with `--json` and without `--trust`
- **THEN** stdout is a failure envelope with `AUTH/CONSENT_REQUIRED` listing its declared permissions, exit 3, and nothing is committed

#### Scenario: Partial env grant
- **WHEN** a community addon declares `env: ["A","B"]` and is installed with `--trust --grant-env A`
- **THEN** the grant recorded is `env: ["A"]`

#### Scenario: Spawn grant
- **WHEN** a community addon declares `spawn: ["devin"]` and is installed with `--trust --grant-spawn devin`
- **THEN** the grant recorded is `spawn: ["devin"]`

#### Scenario: Spawn not granted
- **WHEN** a community addon declares `spawn: ["devin"]` and is installed with `--trust` only
- **THEN** it is committed with `spawn: []` and the preview states that `devin` was not granted

#### Scenario: Interactive consent shows executables
- **WHEN** a community addon declaring `spawn: ["devin"]` is installed in the TUI
- **THEN** the confirmation lists `devin` as an executable the addon may start, and the user can grant or refuse it

#### Scenario: Official install
- **WHEN** an official addon is installed in headless mode without flags
- **THEN** it is committed with its effective permissions and no consent flags are required

#### Scenario: Headless preview
- **WHEN** an operation runs with `--json`
- **THEN** the operation result includes the permission preview in the JSON envelope without extra stdout output
