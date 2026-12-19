# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-ADDON-08 Permission declarations
A manifest MAY declare `permissions.auth` (boolean), `permissions.env` (list of environment variable names matching `^[A-Z_][A-Z0-9_]*$`) and `permissions.spawn` (list of executable names: a bare file name without a path separator, matching `^[A-Za-z0-9][A-Za-z0-9._-]*$`). Declarations are requests only: the SDK SHALL model what the host granted as a separate `GrantedPermissions` value, and an addon SHALL NOT be able to declare its trust tier.

#### Scenario: Invalid env name
- **WHEN** a manifest declares `permissions.env: ["path"]`
- **THEN** validation fails with `VALIDATION/INVALID_MANIFEST` naming `permissions.env`

#### Scenario: Trust tier in manifest is ignored
- **WHEN** a manifest contains a `trustTier` field
- **THEN** the decoded manifest does not contain it

#### Scenario: Spawn declares executable names
- **WHEN** a manifest declares `permissions.spawn: ["devin"]`
- **THEN** validation succeeds and the decoded manifest keeps `spawn: ["devin"]`

#### Scenario: Spawn rejects paths and wildcards
- **WHEN** a manifest declares `permissions.spawn` containing `/usr/bin/devin`, `../devin`, `*` or an empty string
- **THEN** validation fails with `VALIDATION/INVALID_MANIFEST` naming `permissions.spawn` and each invalid entry

#### Scenario: Existing manifests are unaffected
- **WHEN** a manifest that declares no `spawn` is validated
- **THEN** the result is the same as before this change and its granted `spawn` is empty
