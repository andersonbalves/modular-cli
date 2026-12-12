# Spec Delta

## MODIFIED Requirements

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
