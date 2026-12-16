# module-contract Specification

## Purpose

Defines the privileged contract that built-in modules use to administer the CLI (installed addons, settings and policy), which addons can never reach.

## Requirements

### Requirement: REQ-MOD-01 Module context
The module context SHALL extend the addon context with `moduleId` and administration ports `addons`, `settings` and `policy`. Only sources listed as modules in the policy SHALL receive it; addons SHALL never receive administration ports.

#### Scenario: Addon cannot obtain admin ports
- **WHEN** an addon command inspects its context
- **THEN** it has no `addons`, `settings` or `policy` member

#### Scenario: Package impersonating a module
- **WHEN** an installed package has the same name as a policy module but is loaded from the addon home
- **THEN** it is treated as a community addon and receives no admin ports

### Requirement: REQ-MOD-02 Policy view
`policy` SHALL expose a read-only view of the catalog, trusted registries, install flags and ceilings, and a pure query that returns the computed trust tier and effective permissions for a given package description.

#### Scenario: Preview before install
- **WHEN** a module asks for the effective permissions of a catalog package declaring `env: ["A","B"]` with ceiling `["A"]`
- **THEN** it receives `env: ["A"]` and trust tier `official` for a trusted registry origin

### Requirement: REQ-MOD-03 Addon administration reads
`addons.list()` SHALL return every installed addon with package name, version, origin, source, trust tier, enabled flag, installation date, declared and effective permissions and the cache status (valid or invalid with error code).

#### Scenario: Invalid addon is listed
- **WHEN** an installed addon failed manifest validation
- **THEN** `list()` includes it with status invalid and the error code

### Requirement: REQ-MOD-04 Settings administration reads
`settings` SHALL return the full effective `cli` settings, the config file path, all addon sections, and per-addon settings views with secret values masked.

#### Scenario: Secret masked
- **WHEN** a module reads the settings view of `skills` with a secret `token`
- **THEN** the value is shown masked and the key is listed as secret

### Requirement: REQ-MOD-05 Write operations are declared, not implemented
The contract SHALL declare `install`, `update`, `uninstall`, `rollback`, `setEnabled`, `setGrants`, `setCliSetting`, `setAddonSetting`, `resetCliSettings`, `prepareInstall`, `commit`, `abort`, and `scaffold.writeProject`, returning `ResultAsync`/`Result` of `CliError`. Writes SHALL implement the installation, administration and configuration capabilities and never return `NOT_IMPLEMENTED`. Installation uses two-phase preparation; scaffolding refuses non-empty targets.

#### Scenario: Write before addon-lifecycle
- **WHEN** a module calls `addons.install("@modular-cli/addon-skills")` with consent
- **THEN** it resolves `Ok` with the installed package information, or a `CliError` from the installation capability

#### Scenario: Prepared operation ownership
- **WHEN** an operation is prepared for a command
- **THEN** its opaque handle is single-use, is valid only for that command, and is aborted automatically if the command ends without commit or abort

#### Scenario: Abort prepared operation
- **WHEN** a module aborts a prepared operation more than once
- **THEN** abort succeeds without changing the active generation or another operation

### Requirement: REQ-MOD-06 Prepared transaction ownership transfer
The host SHALL consume a prepared install or update exactly once and retain cleanup responsibility until the commit flow takes over. Setup failures MUST resolve as CliError values.

#### Scenario: Setup fails
- **WHEN** a dependency or commit loader fails after preparation and before transfer
- **THEN** the caller receives INTERNAL/UNEXPECTED_FAILURE, staging is removed, the lock is immediately reusable and pointer, state and cache remain unchanged

#### Scenario: Competing calls
- **WHEN** a second commit races the first or a foreign command tries to finalize the handle
- **THEN** the contender receives CONFLICT/INVALID_PREPARED_OPERATION and cannot release the first transaction

#### Scenario: Abort and cleanup
- **WHEN** abort or command cleanup repeats while the commit loader is unavailable
- **THEN** the open transaction is cleaned exactly once without loading the commit flow or interfering with an in-flight commit

#### Scenario: Post-commit failure
- **WHEN** an allowlisted rebuild fails after the pointer switch
- **THEN** INSTALL_SCRIPTS_FAILED preserves the committed generation and the handle cannot be reused
