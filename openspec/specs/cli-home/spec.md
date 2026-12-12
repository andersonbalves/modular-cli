# cli-home Specification

## Purpose

Defines the CLI home: where it is, its layout, who owns each file, the formats the host reads, how invalid content is handled, and the consistency guarantees for several CLI processes sharing it.

## Requirements

### Requirement: REQ-HOME-01 Location
The CLI home SHALL be `MODULAR_CLI_HOME` when set (resolved to an absolute path from the current directory) and `~/.modular-cli` otherwise. If it cannot be created or written, the CLI SHALL fail with `INTERNAL/CLI_HOME_UNAVAILABLE` naming the path, exit 1.

#### Scenario: Override for development
- **WHEN** `MODULAR_CLI_HOME=./.user/.modular-cli` and the CLI runs from the repository root
- **THEN** every file the CLI reads or creates is under that directory and nothing is created in `~/.modular-cli`

#### Scenario: Unwritable home
- **WHEN** the home points to a read-only directory
- **THEN** the command fails with `INTERNAL/CLI_HOME_UNAVAILABLE` naming the path

### Requirement: REQ-HOME-02 Layout and ownership
The CLI home SHALL contain `config.yaml` (owned by the user), `state/addons.json` and `state/secrets.json` (owned by the CLI), `addons/` (`current` pointer file naming the active generation `addons/generations/<n>/`, which is the npm project; `manifest-cache.json` derived), `auth/`, `locks/` and `outbox/`. Missing directories SHALL be created on first use; an absent `config.yaml` SHALL mean all defaults.

#### Scenario: First run
- **WHEN** the CLI runs with an empty home
- **THEN** it creates the directories it needs, does not create `config.yaml`, and runs with default settings

### Requirement: REQ-HOME-03 config.yaml holds preferences only
The host SHALL read `config.yaml` as a `cli` section (`theme`, `telemetry.enabled`, `showFarewell`) plus one section per addon id. Reading SHALL never rewrite the file; only explicit configuration commands may change it. Unknown keys in `cli` SHALL produce a warning naming them; an invalid value SHALL produce a warning and use that key's default.

#### Scenario: Invalid value
- **WHEN** `config.yaml` sets `cli.theme: 42`
- **THEN** stderr warns naming `cli.theme`, and the default theme is used

#### Scenario: Unparseable YAML
- **WHEN** `config.yaml` is not valid YAML
- **THEN** stderr warns naming the file and line, and all defaults are used; the command still runs

### Requirement: REQ-HOME-04 state/addons.json format
`state/addons.json` SHALL be `{ "schemaVersion": 1, "addons": { <packageName>: { enabled, origin, source?, installedAt, grants: { env: [...] } } } }`. It SHALL NOT contain trust tier or `auth` grants.

#### Scenario: Unknown schema version
- **WHEN** `schemaVersion` is greater than the CLI supports
- **THEN** stderr warns that the state comes from a newer CLI, every addon is treated as enabled without grants, and the file is not modified

#### Scenario: Invalid entry
- **WHEN** one entry has `enabled: "yes"`
- **THEN** that entry is ignored with a warning naming the package, and the other entries apply

### Requirement: REQ-HOME-05 state/secrets.json protection
`state/secrets.json` SHALL hold secret addon settings keyed by addon id, with owner-only permissions (0600 on POSIX). When the file is readable by other users, the host SHALL warn naming the file and keep reading it.

#### Scenario: Wide permissions
- **WHEN** the file has mode 0644 on Linux
- **THEN** stderr warns naming the file and the expected mode

### Requirement: REQ-HOME-06 Consistent reads without locks
The host SHALL read CLI home files without taking locks. Every writer SHALL replace files by writing a temporary file in the same directory and renaming it, so a reader sees either the old or the new complete file.

#### Scenario: Concurrent cache rebuild
- **WHEN** two CLI processes rebuild `manifest-cache.json` at the same time
- **THEN** both commands succeed and the final file is one complete, valid cache

#### Scenario: Interrupted write
- **WHEN** a process is killed while writing a temporary file
- **THEN** the original file is unchanged and the leftover temporary file is ignored and removed on a later run
