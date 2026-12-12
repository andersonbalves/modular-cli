# addon-administration Specification

## Purpose

Lets the user see which addons are installed and control, after installation, whether each one runs and which permissions it keeps.

## Requirements

### Requirement: REQ-ADM-01 List addons
`addon list` SHALL show every installed addon, module and built-in addon with package, version, trust tier, origin, enabled flag, effective permissions and status (valid, or invalid with its error code). With `--json`, `data` SHALL be the array of these entries.

#### Scenario: Invalid addon visible
- **WHEN** an installed addon failed manifest validation
- **THEN** `addon list` shows it with status invalid and its error code

#### Scenario: Empty home
- **WHEN** no addon is installed
- **THEN** the command lists only modules and built-ins and exits 0

### Requirement: REQ-ADM-02 Enable and disable
`addon enable <package>` and `addon disable <package>` SHALL set the enabled flag in `state/addons.json` under the `addons` lock. Modules SHALL NOT be disabled (`CONFLICT/MODULE_CANNOT_BE_DISABLED`); an unknown package SHALL fail with `NOT_FOUND/ADDON_NOT_INSTALLED`.

#### Scenario: Disable
- **WHEN** the user disables `@acme/skills`
- **THEN** on the next run its commands are absent from help and running one fails as an unknown command

#### Scenario: Idempotent
- **WHEN** the user disables an addon that is already disabled
- **THEN** the command succeeds and the state file is not rewritten

#### Scenario: Concurrent state writers
- **WHEN** enable, disable or grant changes overlap with installation, update, removal or rollback
- **THEN** they serialize through the addons lock and no committed state update is lost

### Requirement: REQ-ADM-03 Review and revoke grants
`addon permissions <package>` SHALL show declared, ceiling, granted and effective permissions. `--revoke-env <names>` SHALL remove those variables from the grant and `--grant-env <names>` SHALL add variables only if declared and within the ceiling; anything else SHALL fail with `VALIDATION/PERMISSION_NOT_GRANTABLE` naming it.

#### Scenario: Grant beyond ceiling
- **WHEN** the user grants `HOME` to a community addon that did not declare it
- **THEN** the command fails with `VALIDATION/PERMISSION_NOT_GRANTABLE` naming `HOME`, exit 2

#### Scenario: Revocation applies on next run
- **WHEN** the user revokes `TOKEN` from an addon
- **THEN** on the next run `getEnv("TOKEN")` returns `undefined` for that addon

#### Scenario: Official addons have no grant to change
- **WHEN** the user runs `--grant-env` on an official addon
- **THEN** the command fails with `VALIDATION/PERMISSION_NOT_GRANTABLE` explaining that official permissions come from the policy
