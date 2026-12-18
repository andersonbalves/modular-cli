# command-dispatch Specification

## Purpose

Defines how the `modular-cli` executable turns command-line arguments into one command execution: command tree, global flags, help, root shell, execution mode, output, exit codes and cancellation.

## Requirements

### Requirement: REQ-CMD-01 Command tree from manifests
The CLI SHALL expose every command of every loaded source as a subcommand path built from its manifest `path`, with shared groups created for intermediate segments. Two sources declaring the same path SHALL NOT both be registered: the first source in discovery order wins and the other command is reported as a warning naming both sources.

#### Scenario: Nested path
- **WHEN** addon `skills` declares `["skills", "list"]`
- **THEN** `modular-cli skills list` runs that command and `modular-cli skills --help` lists `list`

#### Scenario: Path conflict
- **WHEN** two installed addons declare `["list", "skills"]`
- **THEN** only the first in discovery order is registered and stderr shows a PT-BR warning naming both packages

### Requirement: REQ-CMD-02 Global flags
The CLI SHALL accept `--json`, `--no-tui`, `--simulate-tui`, `--theme <name>`, `--verbose`, `-V/--version` and `-h/--help` before or after the command path.

#### Scenario: Version
- **WHEN** the user runs `modular-cli --version`
- **THEN** stdout is the CLI version from its package manifest and the exit code is 0

#### Scenario: Flag after the command
- **WHEN** the user runs `modular-cli skills list --json`
- **THEN** the command runs in headless mode with JSON output

### Requirement: REQ-CMD-03 PT-BR help with command origin
Help text, usage errors and built-in Commander messages SHALL be in PT-BR. The help of each command SHALL show its source as `<addon id> [<trust tier> via <origin>]`, omitting the origin for `builtin`.

#### Scenario: Unknown option
- **WHEN** the user runs `modular-cli skills list --unknown`
- **THEN** stderr shows a PT-BR usage error naming `--unknown` and the exit code is 2

#### Scenario: Origin in help
- **WHEN** the user runs `modular-cli skills list --help` for a community addon installed from a tarball
- **THEN** the help shows `skills [community via tarball]`

### Requirement: REQ-CMD-04 Root and group invocation
Without a command, or with a group that has no own handler, the CLI SHALL open the TUI selector when TUI can open, and otherwise print the corresponding help to stdout with exit code 0.

#### Scenario: No arguments in a terminal
- **WHEN** the user runs `modular-cli` in an interactive TTY outside CI
- **THEN** the root shell TUI opens listing the top-level groups

#### Scenario: No arguments in CI
- **WHEN** `modular-cli` runs with `CI=true`
- **THEN** stdout shows the root help and the exit code is 0

### Requirement: REQ-CMD-05 Execution mode
The CLI SHALL compute the execution environment (TTY on stdin and stdout, `CI` set and not `false`/`0`, `--no-tui`, `--json`, `--simulate-tui`) and run a command in TUI mode only when its `resolveMode` returns `tui` and it provides `loadTui`; otherwise in headless mode. A command that provides no `loadHeadless` and cannot open the TUI SHALL fail with `VALIDATION/TUI_REQUIRED`, exit 2.

#### Scenario: JSON forces headless
- **WHEN** a command whose `resolveMode` is `tuiWhenInteractive()` runs with `--json` in a TTY
- **THEN** it runs headless and no `react` or `ink` module is loaded

#### Scenario: View-only command in CI
- **WHEN** a command with only `loadTui` runs with `CI=true`
- **THEN** it fails with `VALIDATION/TUI_REQUIRED`, stderr names the command and the exit code is 2

#### Scenario: View-only command with JSON
- **WHEN** the same command runs with `--json`
- **THEN** stdout is a failure envelope with `error.code: "TUI_REQUIRED"` and the exit code is 2

### Requirement: REQ-CMD-06 Headless human output
In headless mode without `--json`, a successful command SHALL write its `blocks` (if any), rendered by the host, to stdout, otherwise `data` as indented JSON. A failure SHALL write `✖ [<CATEGORY>] <message>` and, when present, the hint to stderr.

#### Scenario: Failure with hint
- **WHEN** a command fails with `NOT_FOUND/SKILL_NOT_FOUND` and a hint
- **THEN** stderr shows the category, message and hint, stdout is empty, and the exit code is 4

#### Scenario: Blocks rendered
- **WHEN** a command succeeds with a `status` block and a `table` block
- **THEN** stdout shows the status line and then the table

### Requirement: REQ-CMD-07 JSON output
With `--json`, stdout SHALL contain exactly one envelope as defined by the SDK error model and nothing else; warnings and diagnostics SHALL go to stderr. Usage errors SHALL also produce a failure envelope with category `VALIDATION`.

#### Scenario: Success envelope
- **WHEN** `modular-cli skills list --json` succeeds
- **THEN** stdout parses as one JSON document with `schemaVersion: 1`, `ok: true` and the command `data`, and the exit code is 0

#### Scenario: Usage error envelope
- **WHEN** `modular-cli skills list --json --unknown` runs
- **THEN** stdout is a failure envelope with `error.category: "VALIDATION"`, `error.source: "host"` and the exit code is 2

#### Scenario: Warnings stay out of stdout
- **WHEN** a command runs with `--json` and a discovery warning is emitted
- **THEN** the warning appears only on stderr and stdout still parses as one envelope

### Requirement: REQ-CMD-08 Exit codes
The process exit code SHALL be 0 on success, the exit code of the failure's category on failure, 2 on usage errors, and the code returned by the view in TUI mode.

#### Scenario: TUI exit code
- **WHEN** a TUI view calls `onExit(5)`
- **THEN** the process exits with 5

### Requirement: REQ-CMD-09 Cancellation
On the first SIGINT the CLI SHALL abort the running command through its abort signal and exit with 130 once it settles; on a second SIGINT it SHALL exit with 130 immediately. A cancelled command SHALL NOT print a success result.

#### Scenario: Ctrl+C during a headless command
- **WHEN** the user presses Ctrl+C while a headless command awaits a network call that honors the signal
- **THEN** the command resolves `CANCELLED/OPERATION_CANCELLED`, nothing is printed to stdout as success, and the exit code is 130

#### Scenario: Second Ctrl+C
- **WHEN** the command ignores the signal and the user presses Ctrl+C again
- **THEN** the process exits immediately with 130

### Requirement: REQ-CMD-10 Boot cost independent of addons
`--help`, `--version` and command resolution SHALL NOT import code from installed addons or modules, nor `react` or `ink`; only the selected command's source is imported. A headless command that returns blocks or uses `ui` SHALL NOT load `react` or `ink` either.

#### Scenario: Help with many addons
- **WHEN** 20 addons are installed and the user runs `modular-cli --help`
- **THEN** no module from the addon home is loaded and no `react`/`ink` module is loaded

#### Scenario: One addon runs
- **WHEN** the user runs a command of addon `skills`
- **THEN** only `skills` code is imported from the addon home

#### Scenario: Presentation without a framework
- **WHEN** a headless command returns blocks and drives a progress bar
- **THEN** no `react` or `ink` module is loaded

### Requirement: REQ-CMD-11 Watch flag position
The CLI SHALL treat `--watch` as a host flag only when it is the first argument. At any other position it SHALL be passed to the command like any other option, so an Addon may declare its own `--watch` option.

#### Scenario: Leading flag
- **WHEN** `modular-cli --watch skills list` runs with a development Addon directory set
- **THEN** the command runs under the supervisor

#### Scenario: Addon option
- **WHEN** an Addon declares a `--watch` option and `modular-cli tail logs --watch` runs
- **THEN** the option reaches the command and no supervisor starts
