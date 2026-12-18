# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-ADDON-05 Lazy command loaders
A command SHALL provide `loadHeadless` returning a module with an `execute` handler, `loadTui` returning a module with a `View`, or both. Declaring a manifest SHALL NOT import handler or view code. A handler SHALL return a `Result` or `ResultAsync` of `HeadlessOutput` (`data` plus optional presentation `blocks`) or `CliError`.

#### Scenario: Manifest import loads no handler code
- **WHEN** an addon's manifest module is imported and validated
- **THEN** none of its `loadHeadless` or `loadTui` functions has been called

#### Scenario: Handler output
- **WHEN** a headless handler succeeds
- **THEN** it returns `Ok` with `data` and optionally `blocks` for human output

#### Scenario: View-only command
- **WHEN** a command declares `loadTui` and no `loadHeadless`
- **THEN** the manifest is valid

### Requirement: REQ-ADDON-06 Execution mode resolution
A command MAY declare `resolveMode(input, env)` returning `headless` or `tui`. The SDK SHALL export the pure helpers `canOpenTui`, `tuiWhenMissingArgs`, `tuiWhenFlag` and `tuiWhenInteractive`. Without `resolveMode` or `loadTui`, a command SHALL run headless; a command without `loadHeadless` SHALL resolve to `tui`.

#### Scenario: TUI is never chosen when it cannot open
- **WHEN** any helper is evaluated with `jsonOutput`, `forceNoTui`, non-TTY or CI set (property test over all inputs)
- **THEN** it returns `headless`

#### Scenario: Missing argument opens TUI interactively
- **WHEN** `tuiWhenMissingArgs(["name"])` is evaluated in an interactive TTY with argument `name` empty
- **THEN** it returns `tui`

#### Scenario: Simulated TUI
- **WHEN** a helper is evaluated with `simulateTui` set and no condition that forbids TUI
- **THEN** it returns `tui`

#### Scenario: View-only command resolves to TUI
- **WHEN** the mode of a command without `loadHeadless` is resolved
- **THEN** the result is `tui`, even in an environment where the TUI cannot open

## ADDED Requirements

### Requirement: REQ-ADDON-09 A command has a loader
A command definition SHALL provide at least one of `loadHeadless` and `loadTui`. A command with neither SHALL fail manifest validation with `VALIDATION/INVALID_MANIFEST` naming the command path.

#### Scenario: No loader
- **WHEN** a manifest declares a command with neither loader
- **THEN** validation fails with `VALIDATION/INVALID_MANIFEST` naming the command path
