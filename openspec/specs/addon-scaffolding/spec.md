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

### Requirement: REQ-SCAF-04 Generated code follows the visual identity
The generated headless command SHALL return presentation blocks and report work through `ui`, SHALL include a conformance test, and the generated lint configuration SHALL forbid `console` and direct `process.stdout` use in headless code.

#### Scenario: Generated handler uses blocks
- **WHEN** the generated headless handler is inspected
- **THEN** it returns blocks and never writes to the terminal directly

#### Scenario: Generated conformance passes
- **WHEN** a project is generated and its tests run
- **THEN** the conformance test passes without edits

#### Scenario: Direct write is linted
- **WHEN** a headless source file calls `console.log`
- **THEN** the generated lint script fails

### Requirement: REQ-SCAF-05 Watch loop for the generated project
The generated project SHALL include a `dev` script that rebuilds on change, and its README SHALL describe the two-terminal loop: the `dev` script in one and `MODULAR_CLI_DEV_ADDONS=$(pwd) modular-cli --watch <prefix> hello` in the other.

#### Scenario: Script present
- **WHEN** a project is generated
- **THEN** its `package.json` has a `dev` script that runs the TypeScript compiler in watch mode

#### Scenario: Loop works
- **WHEN** the generated project's `dev` script runs, the CLI is started with `--watch` on its command, and a source file changes
- **THEN** the command reruns with the new output
