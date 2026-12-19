# devin-addon Specification

## Purpose

Wraps the Devin terminal agent (`devin acp`) so users chat with Devin inside the CLI's TUI, with the same capabilities they use in Devin's own TUI.

## Requirements

### Requirement: REQ-DEVIN-01 Manifest
The addon SHALL have id and command prefix `devin`, depend only on `@modular-cli/sdk`, `@modular-cli/tui-components`, `@modular-cli/agent-client` and their peers, declare `permissions: { spawn: ["devin"] }` and no other permission, and pass `verifyAddon`.

#### Scenario: Conformance
- **WHEN** `verifyAddon` runs on the manifest with its fixtures
- **THEN** every check passes

#### Scenario: Permissions
- **WHEN** the manifest is inspected
- **THEN** it declares `spawn: ["devin"]` only

### Requirement: REQ-DEVIN-02 Chat command
The addon SHALL provide one view-only command `devin [prompt...]` with options `--continue`, `--resume [session]` and `--model <model>`, whose view runs full screen (REQ-ADDON-10). A given prompt SHALL be submitted as the first turn. `--resume` without a value SHALL open the session picker. `--continue` and `--resume` together SHALL fail validation.

#### Scenario: Outside a terminal
- **WHEN** `devin` runs with `CI=true`
- **THEN** it fails with `VALIDATION/TUI_REQUIRED` and exit code 2, and no process starts

#### Scenario: Initial prompt
- **WHEN** the user runs `devin -- explique este repositório`
- **THEN** the chat opens and the first turn is that prompt

#### Scenario: Conflicting options
- **WHEN** the user runs `devin --continue --resume s1`
- **THEN** it fails with `VALIDATION/INVALID_ARGUMENT` naming both options, and no process starts

#### Scenario: Full screen
- **WHEN** the user runs `devin` in an interactive terminal and leaves with `/exit`
- **THEN** the chat used the whole screen with the prompt at the bottom, and the terminal shows its previous content again

### Requirement: REQ-DEVIN-03 Locating the agent
The addon SHALL start `devin acp` (plus `--model` when given) using the addon setting `binaryPath` when set, otherwise `devin` from `PATH`. A missing executable SHALL show `NOT_FOUND/EXECUTABLE_NOT_FOUND` with a PT-BR hint to install Devin and to set `binaryPath`.

#### Scenario: Not installed
- **WHEN** `devin` is not on `PATH` and `binaryPath` is unset
- **THEN** the view shows the error with the install hint and the command exits with code 4

#### Scenario: Configured path
- **WHEN** `binaryPath` is `/opt/devin/bin/devin`
- **THEN** that file is started with arguments `acp`

#### Scenario: Configured path with another name
- **WHEN** `binaryPath` points to a file not named `devin`
- **THEN** the view shows `AUTH/CAPABILITY_DENIED` and no process starts

### Requirement: REQ-DEVIN-04 Devin mentions
The addon SHALL provide `@` completion for files and directories of the working directory, labelling each item with its type, and SHALL send an accepted mention as `@<absolute path>` in the prompt text, the form Devin's own TUI sends (observed with Devin 3000.17.20, which does no mention search over ACP and sends no resource link). Other types in the agent's `mentionTypes` (git, rule, skill, plan, conversation, terminal, codemap) SHALL NOT be offered in this change.

#### Scenario: File mention
- **WHEN** the user types `@READ` in a repository with `README.md`
- **THEN** the list offers `README.md` labelled as a file, and the accepted mention reaches Devin as `@<absolute path>/README.md` in the prompt text

#### Scenario: Directory mention
- **WHEN** the user types `@src` in a repository with a `src/` directory
- **THEN** the list offers `src` labelled as a directory

#### Scenario: No match
- **WHEN** the query matches no file or directory
- **THEN** `@` shows no suggestions, and the prompt stays usable

### Requirement: REQ-DEVIN-05 Vendor extensions degrade
Notifications and requests in Devin's extension namespace that the addon does not support SHALL be ignored (requests answered with method-not-found), and a failure of a supported extension SHALL NOT end the session.

#### Scenario: Unsupported notification
- **WHEN** Devin sends `_cognition.ai/mcp/serversChanged`
- **THEN** it is ignored and the chat continues
