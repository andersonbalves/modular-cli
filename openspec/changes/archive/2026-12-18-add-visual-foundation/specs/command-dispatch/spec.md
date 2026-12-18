# Spec Delta

## MODIFIED Requirements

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
