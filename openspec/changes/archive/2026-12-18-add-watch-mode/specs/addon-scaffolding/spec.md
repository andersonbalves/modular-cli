# Spec Delta

## ADDED Requirements

### Requirement: REQ-SCAF-05 Watch loop for the generated project
The generated project SHALL include a `dev` script that rebuilds on change, and its README SHALL describe the two-terminal loop: the `dev` script in one and `MODULAR_CLI_DEV_ADDONS=$(pwd) modular-cli --watch <prefix> hello` in the other.

#### Scenario: Script present
- **WHEN** a project is generated
- **THEN** its `package.json` has a `dev` script that runs the TypeScript compiler in watch mode

#### Scenario: Loop works
- **WHEN** the generated project's `dev` script runs, the CLI is started with `--watch` on its command, and a source file changes
- **THEN** the command reruns with the new output
