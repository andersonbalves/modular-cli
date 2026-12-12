# addon-scaffolding Specification

## Purpose

Gives addon authors a working, tested starting project that already follows the addon contract and the project's architecture rules.

## Requirements

### Requirement: REQ-SCAF-01 Generate an addon project
`init addon [directory]` SHALL create a new addon project with: a package name and addon id, `@modular-cli/sdk` and `@modular-cli/tui-components` as peer dependencies matching the host SDK, a manifest using `defineAddon`, one headless command and one TUI view with `resolveMode`, tests using `@modular-cli/sdk/testing`, TypeScript, lint and test scripts, and README/AGENTS files.

#### Scenario: Generated project passes its checks
- **WHEN** a project is generated and its dependencies installed
- **THEN** its typecheck, lint and tests pass without edits

#### Scenario: Generated addon runs
- **WHEN** the generated directory is added to `MODULAR_CLI_DEV_ADDONS`
- **THEN** its headless command runs and its view renders in the CLI

### Requirement: REQ-SCAF-02 Inputs and validation
The command SHALL take the addon id, package name, description and command prefix from flags or, in TUI mode, from a wizard. Invalid ids (per the SDK id rule) or reserved prefixes SHALL fail with the SDK validation codes before writing anything.

#### Scenario: Reserved prefix
- **WHEN** the author chooses prefix `config`
- **THEN** the command fails with `VALIDATION/RESERVED_COMMAND_ROOT` and no file is created

### Requirement: REQ-SCAF-03 Never overwrite
When the target directory exists and is not empty, the command SHALL fail with `CONFLICT/TARGET_NOT_EMPTY` and write nothing.

#### Scenario: Existing directory
- **WHEN** the target directory contains a file
- **THEN** the command fails with `CONFLICT/TARGET_NOT_EMPTY`, exit 5, and the directory is unchanged
