# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-MOD-05 Write operations are declared, not implemented
The contract SHALL declare `install`, `update`, `uninstall`, `rollback`, `setEnabled`, `setGrants`, `setCliSetting`, `setAddonSetting`, `resetCliSettings`, `prepareInstall`, `commit`, `abort`, and `scaffold.writeProject`, returning `ResultAsync`/`Result` of `CliError`. Writes SHALL implement the installation, administration and configuration capabilities and never return `NOT_IMPLEMENTED`. Installation uses two-phase preparation; scaffolding refuses non-empty targets.

#### Scenario: Write before addon-lifecycle
- **WHEN** a module calls `addons.install("@modular-cli/addon-skills")` with consent
- **THEN** it resolves `Ok` with the installed package information, or a `CliError` from the installation capability
