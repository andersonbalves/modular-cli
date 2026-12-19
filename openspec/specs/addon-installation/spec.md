# addon-installation Specification

## Purpose

Defines how addons are installed, updated, uninstalled and rolled back in the addon home so that third-party code reaches the user's machine only with consent, without install scripts, and without ever leaving the addon home half-changed.

## Requirements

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

#### Scenario: Bare package with incompatible latest
- **WHEN** an unrestricted install has an incompatible latest stable version and an earlier compatible stable version
- **THEN** the earlier compatible version is selected and the unrestricted selector is retained for updates

#### Scenario: Dist-tag and prerelease
- **WHEN** an install specifies a dist-tag or an explicit prerelease range
- **THEN** the tag resolves to its tagged version or the range follows npm prerelease rules, and compatibility uses the host SDK version under npm semver rules

### Requirement: REQ-INST-04 Staged transaction
Install, update and uninstall SHALL be prepared in a new addon home generation and committed only by atomically replacing the `addons/current` pointer. Before the commit, the active generation, `state/` and the manifest cache SHALL be unchanged.

#### Scenario: Rejected install leaves no trace
- **WHEN** an install fails validation, is refused by policy or consent is denied
- **THEN** the active generation, `addons/current`, `state/addons.json` and `manifest-cache.json` are byte-for-byte unchanged and the new generation directory is removed

#### Scenario: Interrupted before commit
- **WHEN** the process is killed while npm runs in the new generation
- **THEN** the next CLI run uses the unchanged active generation, and the next install removes the leftover uncommitted generation

#### Scenario: Older generation in use
- **WHEN** a running process holds a lease for a generation older than the rollback target
- **THEN** cleanup keeps that generation until the lease is released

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

#### Scenario: Update all is atomic
- **WHEN** an update of all registry addons fails before commit for any addon
- **THEN** none of the selected addon updates is committed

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
Operations that change the addon home or addon state SHALL hold the `addons` lock. Secret writes SHALL also hold the `secrets` lock; config secret writes take `config` then `secrets`. A second writer SHALL fail immediately with `CONFLICT/OPERATION_IN_PROGRESS` naming the holder's process id when available. An unlocked file with stale metadata SHALL be reused only after safely acquiring its OS lock.

#### Scenario: Concurrent installs
- **WHEN** two `addon install` commands start at the same time
- **THEN** one completes and the other fails with `CONFLICT/OPERATION_IN_PROGRESS`, exit 5

#### Scenario: Stale lock
- **WHEN** the lock file names a process that is not running
- **THEN** the next install acquires the unlocked OS lock, replaces the stale metadata and proceeds

#### Scenario: Concurrent stale recovery
- **WHEN** two processes recover the same stale lock concurrently
- **THEN** at most one holds the resource lock, and neither can remove or replace the other's live lock

#### Scenario: Locking unavailable
- **WHEN** the filesystem cannot provide safe lock semantics
- **THEN** the operation fails closed with a diagnostic identifying the lock path

#### Scenario: Journal after interruption
- **WHEN** a process dies after switching the pointer but before writing all state, cache and secret deletions
- **THEN** boot fails closed for affected addons and the next writer completes the journal under the required locks, even if recovery is interrupted and repeated

### Requirement: REQ-INST-13 npm configuration and failures
npm SHALL be the npm of the active bundled runtime (the system npm only when the CLI runs from a development entry), SHALL run with the user's own configuration, overridable per operation by `--registry <url>`, and without installing peer dependencies. An npm failure SHALL fail with `NETWORK/REGISTRY_UNAVAILABLE` when the registry cannot be reached and `INTERNAL/NPM_FAILED` otherwise, including the last lines of npm output in the hint.

#### Scenario: Registry offline
- **WHEN** the registry is unreachable during install
- **THEN** the command fails with `NETWORK/REGISTRY_UNAVAILABLE`, exit 6, and nothing is committed

#### Scenario: Trust from resolved host
- **WHEN** a catalog package is installed with `--registry` pointing to a host not in the trusted registries
- **THEN** it is installed as `community` and requires consent

#### Scenario: Bundled npm used
- **WHEN** an addon is installed from a CLI installed in the CLI home and the system `PATH` has a different npm
- **THEN** the npm version recorded in the operation's diagnostics is the bundled runtime's npm

### Requirement: REQ-INST-14 Cancellation
Ctrl+C before commit SHALL abort npm, remove the uncommitted generation and exit 130 with nothing committed. Once the commit starts, the CLI SHALL finish it before exiting.

#### Scenario: Ctrl+C during download
- **WHEN** the user presses Ctrl+C while npm downloads into the new generation
- **THEN** the exit code is 130 and the active generation is unchanged
