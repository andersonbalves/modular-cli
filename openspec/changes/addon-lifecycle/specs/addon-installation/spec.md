# Spec Delta

## Purpose

Defines how addons are installed, updated, uninstalled and rolled back in the addon home so that third-party code reaches the user's machine only with consent, without install scripts, and without ever leaving the addon home half-changed.

## ADDED Requirements

### Requirement: REQ-INST-01 Install spec
`addon install <spec>` SHALL accept a package name with an optional semver range or dist-tag, or a path to a `.tgz` file (origin `tarball`). Any other spec SHALL fail with `VALIDATION/INVALID_INSTALL_SPEC` before contacting the registry.

#### Scenario: Directory path rejected
- **WHEN** the user runs `modular-cli addon install ./my-addon`
- **THEN** the command fails with `VALIDATION/INVALID_INSTALL_SPEC`, exit 2, with a hint pointing to `MODULAR_CLI_DEV_ADDONS`

### Requirement: REQ-INST-02 Policy gates before download
Install and update SHALL fail before any download with `CONFLICT/ADDON_INSTALL_DISABLED` when the policy sets `allowAddonInstall: false`, and with `CONFLICT/COMMUNITY_ADDONS_DISABLED` when the package is not in the catalog and the policy sets `allowCommunityAddons: false`.

#### Scenario: Community disabled
- **WHEN** community addons are disabled and the user installs a package outside the catalog
- **THEN** the command fails with `CONFLICT/COMMUNITY_ADDONS_DISABLED`, exit 5, and nothing is downloaded

### Requirement: REQ-INST-03 Compatible version resolution
For registry specs, the CLI SHALL choose the highest version that matches the requested range and whose `peerDependencies["@modular-cli/sdk"]` accepts the host SDK version. When none qualifies, it SHALL fail with `CONFLICT/NO_COMPATIBLE_VERSION` listing the newest versions and their SDK ranges.

#### Scenario: Newest version needs a newer SDK
- **WHEN** `@acme/skills` has 2.0.0 requiring sdk `^1.0.0` and 1.4.0 requiring `^0.1.0`, and the host SDK is 0.1.3
- **THEN** version 1.4.0 is installed

#### Scenario: No compatible version
- **WHEN** every version requires an SDK range the host does not satisfy
- **THEN** the command fails with `CONFLICT/NO_COMPATIBLE_VERSION`, exit 5, listing versions and ranges, and nothing is downloaded

### Requirement: REQ-INST-04 Staged transaction
Install, update and uninstall SHALL be prepared in a new addon home generation and committed only by atomically replacing the `addons/current` pointer. Before the commit, the active generation, `state/` and the manifest cache SHALL be unchanged.

#### Scenario: Rejected install leaves no trace
- **WHEN** an install fails validation, is refused by policy or consent is denied
- **THEN** the active generation, `addons/current`, `state/addons.json` and `manifest-cache.json` are byte-for-byte unchanged and the new generation directory is removed

#### Scenario: Interrupted before commit
- **WHEN** the process is killed while npm runs in the new generation
- **THEN** the next CLI run uses the unchanged active generation, and the next install removes the leftover uncommitted generation

### Requirement: REQ-INST-05 Inspection in a separate process
The manifest of a staged package SHALL be imported and validated in a child process, never in the CLI process. A manifest that fails validation SHALL abort the operation with the SDK error code.

#### Scenario: Manifest with side effects
- **WHEN** a staged addon's manifest module writes a file at import time
- **THEN** the write happens only inside the child process, and an invalid manifest aborts with its validation code

### Requirement: REQ-INST-06 No install scripts by default
npm SHALL run with install scripts disabled. After commit, install scripts SHALL run only for packages listed in the `installScripts` of the addon's catalog entry and only when its trust tier is `official`.

#### Scenario: Community postinstall
- **WHEN** a community addon or one of its dependencies declares a `postinstall` script
- **THEN** the script does not run

#### Scenario: Allowlisted native dependency
- **WHEN** an official addon's catalog entry lists `better-sqlite3` in `installScripts`
- **THEN** after commit the install scripts of `better-sqlite3` run, and no other package's scripts run

### Requirement: REQ-INST-07 Consent
Before commit, the user SHALL see the package, version, trust tier, origin, and declared versus effective permissions. In headless mode, a community addon SHALL require `--trust`, and each environment variable to grant SHALL be listed in `--grant-env`; otherwise the operation fails with `AUTH/CONSENT_REQUIRED` listing what was requested.

#### Scenario: Headless community without trust
- **WHEN** a community addon is installed with `--json` and without `--trust`
- **THEN** stdout is a failure envelope with `AUTH/CONSENT_REQUIRED` listing its declared permissions, exit 3, and nothing is committed

#### Scenario: Partial env grant
- **WHEN** a community addon declares `env: ["A","B"]` and is installed with `--trust --grant-env A`
- **THEN** the grant recorded is `env: ["A"]`

#### Scenario: Official install
- **WHEN** an official addon is installed in headless mode without flags
- **THEN** it is committed with its effective permissions and no consent flags are required

### Requirement: REQ-INST-08 Commit effects
After commit the CLI SHALL record the package in `state/addons.json` (enabled, origin, source, installation time, grants) and write its manifest cache entry, both atomically. Its commands SHALL be available on the next run without a cache rebuild.

#### Scenario: Install then run
- **WHEN** `addon install @modular-cli/addon-skills` succeeds
- **THEN** `modular-cli skills --help` on the next run lists its commands and the boot imports no addon code

### Requirement: REQ-INST-09 Update
`addon update [package]` SHALL update one or all installed registry addons to their highest compatible version within the range recorded at install, through the same staged transaction. Permissions newly declared by the new version SHALL require consent as in REQ-INST-07; previously granted permissions are kept.

#### Scenario: New permission on update
- **WHEN** the new version of a community addon declares a new env variable
- **THEN** headless update without `--grant-env` for it keeps the old grant and the new variable is not granted

#### Scenario: Nothing to update
- **WHEN** every addon is already at its highest compatible version
- **THEN** the command succeeds with a PT-BR message saying no updates are available and nothing is written

### Requirement: REQ-INST-10 Uninstall
`addon uninstall <package>` SHALL remove the package through the staged transaction, its state entry, its cache entry and its secrets; its `config.yaml` section SHALL be kept. An unknown package SHALL fail with `NOT_FOUND/ADDON_NOT_INSTALLED`.

#### Scenario: Config kept
- **WHEN** addon `skills` is uninstalled
- **THEN** its section in `config.yaml` is unchanged and its keys in `state/secrets.json` are removed

### Requirement: REQ-INST-11 Rollback
The generation active before the last committed operation SHALL be kept with a snapshot of `state/addons.json` taken at commit. `addon rollback` SHALL point `addons/current` back to it and restore the snapshot; without a previous generation it SHALL fail with `NOT_FOUND/NO_ROLLBACK_AVAILABLE`.

#### Scenario: Roll back an update
- **WHEN** an update to 1.5.0 is committed and the user runs `addon rollback`
- **THEN** the previous version, its state entry and grants are restored and its cache entry is rebuilt

### Requirement: REQ-INST-12 One writer at a time
Operations that change the addon home or `state/` SHALL hold the `addons` lock. A second operation SHALL fail immediately with `CONFLICT/OPERATION_IN_PROGRESS` naming the holder's process id; a lock whose process no longer exists SHALL be cleared and taken.

#### Scenario: Concurrent installs
- **WHEN** two `addon install` commands start at the same time
- **THEN** one completes and the other fails with `CONFLICT/OPERATION_IN_PROGRESS`, exit 5

#### Scenario: Stale lock
- **WHEN** the lock file names a process that is not running
- **THEN** the next install clears it and proceeds

### Requirement: REQ-INST-13 npm configuration and failures
npm SHALL run with the user's own configuration, overridable per operation by `--registry <url>`, and without installing peer dependencies. An npm failure SHALL fail with `NETWORK/REGISTRY_UNAVAILABLE` when the registry cannot be reached and `INTERNAL/NPM_FAILED` otherwise, including the last lines of npm output in the hint.

#### Scenario: Registry offline
- **WHEN** the registry is unreachable during install
- **THEN** the command fails with `NETWORK/REGISTRY_UNAVAILABLE`, exit 6, and nothing is committed

#### Scenario: Trust from resolved host
- **WHEN** a catalog package is installed with `--registry` pointing to a host not in the trusted registries
- **THEN** it is installed as `community` and requires consent

### Requirement: REQ-INST-14 Cancellation
Ctrl+C before commit SHALL abort npm, remove the uncommitted generation and exit 130 with nothing committed. Once the commit starts, the CLI SHALL finish it before exiting.

#### Scenario: Ctrl+C during download
- **WHEN** the user presses Ctrl+C while npm downloads into the new generation
- **THEN** the exit code is 130 and the active generation is unchanged
