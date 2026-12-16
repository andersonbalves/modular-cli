# self-update Specification

## Purpose

Defines how users update, inspect and roll back the CLI installed in the CLI home without breaking a working installation or other running CLI processes.

## Requirements

### Requirement: REQ-UPD-01 Update to a target version
`self update` SHALL resolve the target (`--version`, or the latest of `--channel`, default `latest`), install it with the bundled npm into a temporary version directory, install its runtime if the Node version differs, verify it by running its `--version` with its runtime, and only then replace `versions/current` atomically.

#### Scenario: Update
- **WHEN** 0.2.0 is the latest on the channel and 0.1.0 is active
- **THEN** after `self update`, `versions/current` names 0.2.0 and `versions/0.1.0` still exists

#### Scenario: Already up to date
- **WHEN** the active version is the target
- **THEN** the command succeeds with a PT-BR message and writes nothing

#### Scenario: Verification fails
- **WHEN** the new version's `--version` exits non-zero
- **THEN** the pointer is unchanged, the temporary directory is removed, and the command fails with `INTERNAL/UPDATE_VERIFICATION_FAILED`

### Requirement: REQ-UPD-02 Interruption and concurrency
Updates SHALL hold the `self-update` lock; a concurrent update SHALL fail with `CONFLICT/OPERATION_IN_PROGRESS`. Interruption before the pointer replacement SHALL leave the previous version active. Processes already running SHALL keep using the version they started with.

#### Scenario: Killed during download
- **WHEN** the update process is killed while npm downloads
- **THEN** the next run uses the previous version, and the next update removes the leftover temporary directory

#### Scenario: Running command during update
- **WHEN** a long command started on 0.1.0 is running while the update switches to 0.2.0
- **THEN** the running command completes on 0.1.0

### Requirement: REQ-UPD-03 Rollback and status
`self rollback` SHALL point `versions/current` to the previous installed version, or fail with `NOT_FOUND/NO_ROLLBACK_AVAILABLE`. `self status` SHALL show the active version, its Node version, installed versions, channel and whether `bin/` is on the `PATH`.

#### Scenario: Rollback
- **WHEN** 0.2.0 is active and 0.1.0 is installed
- **THEN** after `self rollback`, `modular-cli --version` prints 0.1.0

### Requirement: REQ-UPD-04 Retention
After a successful update the CLI SHALL keep the active and previous versions and delete older versions only when they are not in use by a running CLI process. A runtime SHALL be kept while any retained version references it. Versions still in use SHALL be reconsidered for deletion during a later successful update.

#### Scenario: Old versions removed
- **WHEN** versions 0.1.0, 0.2.0 exist and 0.3.0 is installed
- **THEN** 0.1.0 and any runtime only it used are removed if no process is using 0.1.0

#### Scenario: Older version still in use
- **WHEN** a command started on 0.1.0 is still running after updates to 0.2.0 and 0.3.0
- **THEN** 0.1.0 and its runtime remain available until the command exits, and a later successful update can remove them

### Requirement: REQ-UPD-05 User data untouched and addon compatibility
Updates and rollbacks SHALL NOT modify `addons/`, `state/` or `config.yaml`. On the first run of a new version, addons whose manifests are not compatible with its SDK SHALL be reported as warnings naming each addon, without failing the boot.

#### Scenario: Incompatible addon after update
- **WHEN** an installed addon requires an SDK range the new version does not satisfy
- **THEN** the first run warns naming it and `addon update` as the fix, and other commands run

### Requirement: REQ-UPD-06 Registry failures
An unreachable registry SHALL fail with `NETWORK/REGISTRY_UNAVAILABLE`; an unknown target version SHALL fail with `NOT_FOUND/VERSION_NOT_FOUND`; nothing SHALL change in either case.

#### Scenario: Unknown version
- **WHEN** the user runs `self update --version 9.9.9`
- **THEN** the command fails with `NOT_FOUND/VERSION_NOT_FOUND`, exit 4
