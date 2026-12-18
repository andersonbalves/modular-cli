# headless-presentation Specification

## Purpose

Defines how a headless command presents its result and its progress: a closed vocabulary of presentation blocks rendered by the Host, and a Host-owned `ui` port for spinners and progress bars, so every Addon looks and behaves alike without controlling the terminal.

## Requirements

### Requirement: REQ-PRES-01 Block vocabulary
A headless result MAY carry `blocks`, an ordered list drawn only from these kinds: `status` (level `success`, `error`, `warning` or `info`, and text), `text` (optional tone), `table`, `tree`, `keyValue`, `section` (title and nested blocks), `list` (optionally ordered) and `code`. `section` nesting SHALL NOT exceed 3 levels.

#### Scenario: Known kinds render
- **WHEN** a handler returns one block of each kind
- **THEN** the human output shows every block in order

#### Scenario: Unknown kind
- **WHEN** a handler returns a block whose kind is not in the vocabulary
- **THEN** the result is rejected as in REQ-PRES-03

#### Scenario: Nesting too deep
- **WHEN** a handler returns sections nested 4 levels deep
- **THEN** the result is rejected as in REQ-PRES-03

### Requirement: REQ-PRES-02 Blocks are presentation only
Blocks SHALL affect human output only. With `--json`, stdout SHALL carry the envelope built from `data`, and blocks SHALL NOT appear in it. A result without `blocks` SHALL be shown in human output as `data` in indented JSON.

#### Scenario: JSON ignores blocks
- **WHEN** a command returns `data` and `blocks` and runs with `--json`
- **THEN** stdout is one envelope whose `data` equals the returned `data` and contains no block

#### Scenario: No blocks
- **WHEN** a command returns only `data` and runs without `--json`
- **THEN** stdout is `data` as indented JSON

### Requirement: REQ-PRES-03 Invalid output is a failure
A headless result whose `blocks` do not match the vocabulary SHALL NOT be written. The command SHALL fail with `INTERNAL/INVALID_ADDON_OUTPUT` naming the addon and the first issue under `--verbose`, with exit code 1, honoring `--json`.

#### Scenario: Invalid blocks in human mode
- **WHEN** a handler returns a `table` block whose row has a key that is not a column
- **THEN** stderr shows `INVALID_ADDON_OUTPUT` naming the addon, stdout is empty and the exit code is 1

#### Scenario: Invalid blocks with JSON
- **WHEN** the same result is returned with `--json`
- **THEN** stdout is a failure envelope with `error.code: "INVALID_ADDON_OUTPUT"` and the exit code is 1

### Requirement: REQ-PRES-04 Theme, color and width
The Host SHALL render blocks with the semantic tokens of the active theme. With `NO_COLOR` set or no color support, output SHALL contain no ANSI color codes and every `status` SHALL stay identifiable by its symbol and label. No rendered line SHALL exceed the terminal width, defaulting to 80 columns when it is unknown.

#### Scenario: NO_COLOR
- **WHEN** a `status` block of level `error` renders with `NO_COLOR=1`
- **THEN** the output has no ANSI color codes and contains the error symbol and label

#### Scenario: Narrow terminal
- **WHEN** a `table` block renders in a terminal of width W (property test over widths and rows)
- **THEN** no line exceeds W characters

### Requirement: REQ-PRES-05 Sanitization of Addon text
The Host SHALL remove, from every string of a block, control characters other than newline and tab and every ANSI escape sequence before writing it. Sanitization SHALL be idempotent.

#### Scenario: Escape sequence in text
- **WHEN** a `text` block contains `"\u001b[2J\u001b]0;title\u0007hello"`
- **THEN** the output contains `hello` and no ESC or BEL character

#### Scenario: Idempotent
- **WHEN** any string is sanitized twice (property test)
- **THEN** the second result equals the first

### Requirement: REQ-PRES-06 UI port availability
A handler's context SHALL offer `ui` with `spinner(label)` and `progress({ total, label? })`. A view's context SHALL NOT offer `ui`. `ui` SHALL write only to stderr, never to stdout.

#### Scenario: Handler has ui
- **WHEN** a headless handler receives its context
- **THEN** `ui.spinner` and `ui.progress` are available

#### Scenario: Stdout untouched
- **WHEN** a handler runs a spinner and a progress bar to completion
- **THEN** nothing was written to stdout by them

### Requirement: REQ-PRES-07 Output modes of the ui port
When stderr is a TTY and `CI` is not set, spinner and progress SHALL render as one animated line on stderr, hide the cursor while active and clear the line when they end. Otherwise they SHALL stay silent, except with `--verbose`, where each start, end and every 10% step of a progress SHALL be written as one line.

#### Scenario: Interactive terminal
- **WHEN** a progress of total 10 advances in a TTY outside CI
- **THEN** the progress line on stderr updates in place and is cleared when it is done

#### Scenario: Piped stderr
- **WHEN** the same handler runs with stderr redirected to a file and no `--verbose`
- **THEN** the file is empty

#### Scenario: Verbose in CI
- **WHEN** it runs with `CI=true` and `--verbose`
- **THEN** stderr shows one line at start, one at each 10% step and one at the end

### Requirement: REQ-PRES-08 Progress semantics
A progress value SHALL stay between 0 and `total` and SHALL never decrease through `advance`. After `done` or `fail` the handle SHALL ignore further calls. A `total` that is not a positive integer SHALL make the bar indeterminate. A handle still open when the handler returns SHALL be closed by the Host.

#### Scenario: Clamped
- **WHEN** a progress of total 3 is advanced 5 times
- **THEN** its value is 3 and the percentage shown is 100%

#### Scenario: Invariant
- **WHEN** any sequence of `advance`, `set`, `done` and `fail` calls is applied (property test)
- **THEN** the value is always within `[0, total]` and a finished handle never changes

#### Scenario: Handle left open
- **WHEN** a handler returns without calling `done`
- **THEN** the active line is cleared before the result is written

### Requirement: REQ-PRES-09 The ui port never changes the outcome
`ui` calls SHALL NOT throw and SHALL NOT return a failure. A write error on stderr, an invalid argument or a handle misuse SHALL NOT change the command's result, output or exit code.

#### Scenario: Closed stderr
- **WHEN** stderr is closed while a progress advances
- **THEN** the command still completes with its result and exit code

### Requirement: REQ-PRES-10 Cancellation and logs on stderr
On cancellation the Host SHALL clear the active line and restore the cursor before reporting the cancelled outcome. With `--verbose`, logger lines and the active line SHALL NOT interleave: the active line is cleared before each logger line and redrawn after it.

#### Scenario: Ctrl+C during a progress
- **WHEN** the user presses Ctrl+C while a progress is animating
- **THEN** the line is cleared, the cursor is visible and the exit code is 130

#### Scenario: Log while animating
- **WHEN** a handler logs while a spinner animates with `--verbose`
- **THEN** the log line appears whole on its own line and the spinner is redrawn below it
