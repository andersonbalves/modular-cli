# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-ADDON-04 Command definition
A command definition SHALL declare a non-empty `path` of lowercase kebab-case segments, a `summary`, optional `description`, `examples`, positional `args` (required or optional, variadic only as the last one) and `options`, plus lazy loaders. A `string` option MAY be `valueOptional` (`true` without a value). The validator SHALL reject a variadic argument that is not last, `valueOptional` on a non-`string` option and duplicate paths.

#### Scenario: Duplicate command path
- **WHEN** a manifest declares two commands with path `["skills", "list"]`
- **THEN** validation fails with `VALIDATION/INVALID_MANIFEST` naming the duplicated path

#### Scenario: Variadic argument not last
- **WHEN** a command declares a variadic argument followed by another argument
- **THEN** validation fails with `VALIDATION/INVALID_MANIFEST` naming the command path and the argument

#### Scenario: Option with an optional value
- **WHEN** a command declares `{ name: "resume", type: "string", valueOptional: true }` and runs with `--resume` alone, then with `--resume s1`
- **THEN** the option is `true` the first time and `"s1"` the second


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
