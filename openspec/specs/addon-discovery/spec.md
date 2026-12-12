# addon-discovery Specification

## Purpose

Defines where commands come from (modules, built-in addons, installed addons and development directories), how their manifests are cached and invalidated, how installed packages are reconciled with CLI state, and how shared packages stay single-instance.

## Requirements

### Requirement: REQ-DISC-01 Source order
The engine SHALL discover sources in this order: modules, built-in catalog addons, installed addons, development directories. Disabled installed addons SHALL NOT be registered.

#### Scenario: Disabled addon
- **WHEN** `state/addons.json` marks `@acme/skills` as `enabled: false`
- **THEN** none of its commands appear in help or run

### Requirement: REQ-DISC-02 Manifest cache content
The engine SHALL keep `addons/manifest-cache.json` with, per installed package, its cache key (package name, version, lockfile integrity, CLI version) and the data part of its manifest: id, `apiVersion`, description, commands (path, summary, description, examples, args, options), declared permissions, `commandPrefix` and `configFields`.

#### Scenario: Cache holds no functions
- **WHEN** the cache file is read
- **THEN** it is valid JSON and contains no loader or `resolveMode` code

### Requirement: REQ-DISC-03 Cache invalidation per entry
At boot the engine SHALL compare each installed package's current key with its cache entry; a missing or different entry SHALL be rebuilt by importing that package's manifest only, validated with the SDK validator, and the cache rewritten atomically.

#### Scenario: Package updated outside the CLI
- **WHEN** the lockfile version of `@acme/skills` differs from its cache entry
- **THEN** only `@acme/skills` is imported, its entry is replaced, and the other entries are kept

#### Scenario: CLI version changed
- **WHEN** the CLI version differs from the version stored in the entries
- **THEN** every entry is rebuilt once

### Requirement: REQ-DISC-04 Corrupt or missing cache
A missing, unreadable or invalid cache file SHALL be rebuilt from all installed packages without failing the command; the rebuild SHALL emit one warning to stderr only when the file existed and was invalid.

#### Scenario: Truncated cache
- **WHEN** the cache file contains invalid JSON
- **THEN** the command still runs, stderr shows one warning, and a valid cache is written

### Requirement: REQ-DISC-05 Broken addon isolation
An addon whose manifest fails to import or validate SHALL be skipped with a PT-BR warning naming the package and error code, SHALL be recorded in its cache entry as invalid with that code, and SHALL NOT be imported again until its key changes.

#### Scenario: Invalid manifest
- **WHEN** an installed addon has `apiVersion: 2`
- **THEN** other commands run, stderr warns with `UNSUPPORTED_API_VERSION` naming the package, and the next boot does not import it again

### Requirement: REQ-DISC-06 Stage 2 loading
When a command is selected, the engine SHALL import the manifest module of its source, find the command by path, call `resolveMode` and the chosen loader. A failure to import or a manifest that no longer declares the path SHALL fail with `INTERNAL/ADDON_LOAD_FAILED` naming the package.

#### Scenario: Manifest changed after cache
- **WHEN** the cached path no longer exists in the imported manifest
- **THEN** the command fails with `INTERNAL/ADDON_LOAD_FAILED`, exit 1, and the entry is invalidated for the next boot

### Requirement: REQ-DISC-07 Reconciliation of installed packages
Installed packages SHALL be the dependencies of the `package.json` of the active addon home generation (read once per run from `addons/current`) confirmed by its lockfile; an absent pointer means no installed addons. A package without an entry in `state/addons.json` SHALL be treated as enabled without grants; a state entry without a package SHALL be ignored with a warning.

#### Scenario: Package installed by hand
- **WHEN** a community package is present in the lockfile but not in `state/addons.json`
- **THEN** its commands are available and it receives no community-granted permissions

#### Scenario: Orphan state entry
- **WHEN** `state/addons.json` lists a package not in the lockfile
- **THEN** stderr shows a warning naming it and boot continues

### Requirement: REQ-DISC-08 Development directories
Directories listed in `MODULAR_CLI_DEV_ADDONS` (comma-separated) SHALL be loaded as `local` origin, trust tier `community`, bypassing the manifest cache, only when the policy allows community addons; otherwise they SHALL be ignored with a warning.

#### Scenario: Policy forbids community
- **WHEN** the policy sets `allowCommunityAddons: false` and `MODULAR_CLI_DEV_ADDONS` is set
- **THEN** the directories are ignored and stderr explains why

### Requirement: REQ-DISC-09 Single instance of shared packages
Imports of `@modular-cli/sdk`, `@modular-cli/tui-components`, `react`, `react/jsx-runtime` and `ink` (and their subpaths) from the addon home or development directories SHALL resolve to the host's copies.

#### Scenario: Addon bundles its own React
- **WHEN** an installed addon has its own `react` in its `node_modules` and renders a view using hooks and `tui-components`
- **THEN** the view renders without "Invalid hook call" and receives the host theme
