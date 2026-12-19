# addon-contract Specification

## Purpose

Defines what an addon declares to the CLI (manifest, commands, lazy loaders, execution mode, namespace and permissions) and the rules the host relies on to interpret those declarations without running addon code.

## Requirements

### Requirement: REQ-ADDON-01 Manifest shape
The SDK SHALL define the addon manifest as static, side-effect-free data with `id`, `name`, `version`, `apiVersion`, `description`, `commands`, and optional `permissions`, `commandPrefix`, `configFields` and lazy `loadConfigSchema`. The SDK SHALL export a validator that decodes an untrusted value into a manifest or returns `CliError` `VALIDATION/INVALID_MANIFEST` listing every issue.

#### Scenario: Valid manifest decodes
- **WHEN** the validator receives a manifest with every required field and `apiVersion: 1`
- **THEN** it returns `Ok` with the typed manifest unchanged

#### Scenario: Untrusted manifest with missing and wrong fields
- **WHEN** the validator receives an object without `id` and with `commands` set to a string
- **THEN** it returns `Err` with category `VALIDATION`, code `INVALID_MANIFEST`, and a message naming both `id` and `commands`

#### Scenario: Non-object input never throws
- **WHEN** the validator receives `null`, a number, a function or a circular object
- **THEN** it returns `Err` `VALIDATION/INVALID_MANIFEST` and does not throw

### Requirement: REQ-ADDON-02 Addon id format
An addon `id` SHALL match `^[a-z][a-z0-9]*(-[a-z0-9]+)*$` with at most 40 characters; any other value SHALL fail validation with `VALIDATION/INVALID_MANIFEST` naming the field `id`.

#### Scenario: Id with uppercase is rejected
- **WHEN** the validator receives a manifest with `id: "MySkills"`
- **THEN** it returns `Err` `VALIDATION/INVALID_MANIFEST` naming `id`

#### Scenario: Id format invariant
- **WHEN** any string is checked as an addon id (property test)
- **THEN** it is accepted if and only if it matches the pattern and length limit

### Requirement: REQ-ADDON-03 API version 1 only
The SDK SHALL export the contract version as `API_VERSION = 1`. A manifest whose `apiVersion` is not a supported version SHALL fail with `VALIDATION/UNSUPPORTED_API_VERSION`, carrying the received and supported versions in `details` and a hint to update the CLI or the addon.

#### Scenario: Unknown future version
- **WHEN** the validator receives a manifest with `apiVersion: 2`
- **THEN** it returns `Err` `VALIDATION/UNSUPPORTED_API_VERSION` with `details.received = 2` and `details.supported = "1"`

#### Scenario: Missing version
- **WHEN** the validator receives a manifest without `apiVersion`
- **THEN** it returns `Err` `VALIDATION/INVALID_MANIFEST` naming `apiVersion`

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

### Requirement: REQ-ADDON-07 Command namespace rules
The SDK SHALL export the reserved roots (`config`, `addon`, `self`, `login`, `logout`, `auth`, `help`, `version`) and governed groups (`install`, `list`, `init`, `uninstall`, `update`). A command's first segment SHALL be a governed group or equal the manifest's `commandPrefix`; reserved roots SHALL be rejected for addons.

#### Scenario: Addon uses a reserved root
- **WHEN** the validator receives an addon manifest with a command path starting with `login`
- **THEN** it returns `Err` `VALIDATION/RESERVED_COMMAND_ROOT` naming the path

#### Scenario: Root outside prefix and groups
- **WHEN** a manifest with `commandPrefix: "skills"` declares a command starting with `deploy`
- **THEN** it returns `Err` `VALIDATION/COMMAND_OUTSIDE_NAMESPACE` naming the path and the prefix

#### Scenario: Governed group with owned noun
- **WHEN** a manifest with `commandPrefix: "skills"` declares `["list", "skills"]`
- **THEN** validation succeeds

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

### Requirement: REQ-ADDON-09 A command has a loader
A command definition SHALL provide at least one of `loadHeadless` and `loadTui`. A command with neither SHALL fail manifest validation with `VALIDATION/INVALID_MANIFEST` naming the command path.

#### Scenario: No loader
- **WHEN** a manifest declares a command with neither loader
- **THEN** validation fails with `VALIDATION/INVALID_MANIFEST` naming the command path

### Requirement: REQ-ADDON-10 Full-screen views
A TUI module MAY export `fullScreen: true`. The Host SHALL then render the view in the terminal's alternate screen buffer, below the Host frame's header (REQ-TUI-19), and SHALL restore the previous terminal content when the view ends, whether by `onExit`, `ctrl+c` or a render error. A module without the flag SHALL be mounted inline, as before. The flag SHALL NOT change when a command may open its view (`TUI_REQUIRED` and mode resolution are unchanged).

#### Scenario: Full-screen view
- **WHEN** a command whose TUI module exports `fullScreen: true` opens in an interactive terminal
- **THEN** the view is drawn on the alternate screen below the header, and after it exits the terminal shows what it showed before the command

#### Scenario: Interrupted full-screen view
- **WHEN** the user presses `ctrl+c` in a full-screen view
- **THEN** the command exits with code 130 and the terminal is back on its primary screen

#### Scenario: Inline by default
- **WHEN** a TUI module does not export `fullScreen`
- **THEN** the view is drawn inline below the command line, as before
