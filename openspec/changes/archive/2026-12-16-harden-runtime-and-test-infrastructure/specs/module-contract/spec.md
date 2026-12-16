# Spec Delta

## ADDED Requirements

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
