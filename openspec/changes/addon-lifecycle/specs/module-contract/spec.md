# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-MOD-05 Write operations are declared, not implemented
The contract SHALL declare `install`, `update`, `uninstall`, `rollback`, `setEnabled`, `setGrants`, `setCliSetting`, `setAddonSetting`, `resetCliSettings`, the two-phase `prepareInstall`/`commit`/`abort`, and `scaffold.writeProject` (refusing non-empty targets) returning `ResultAsync`/`Result` of `CliError`. Each SHALL be implemented with the behavior of the `addon-installation`, `addon-administration` and `configuration-management` capabilities, and none SHALL resolve `INTERNAL/NOT_IMPLEMENTED`.

#### Scenario: Write after addon-lifecycle
- **WHEN** a module calls `addons.install("@modular-cli/addon-skills")` with consent
- **THEN** it resolves `Ok` with the installed package information, or a `CliError` from the installation capability
