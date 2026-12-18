# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-TUI-05 Components
The package SHALL export layout (`Stack`, `Row`, `Panel`, `Divider`, `KeyHintBar`), data display (`Text`, `Badge`, `StatusAlert`, `Spinner`, `ProgressBar`, `TaskList`, `DataTable`, `TreeView`) and input (`SelectList`, `MultiSelectList`, `TextInput`) components.

#### Scenario: Table fits the terminal
- **WHEN** a `DataTable` renders in a terminal of width W (property test over widths and rows)
- **THEN** no rendered line exceeds W characters

#### Scenario: Long list scrolls
- **WHEN** a `SelectList` has more items than visible rows and the cursor moves past the last visible item
- **THEN** the window scrolls so the selected item is always visible

## ADDED Requirements

### Requirement: REQ-TUI-08 Progress bar
`ProgressBar` SHALL show a label, a bar and the percentage for a `value` within `total`, clamping values outside the range, and SHALL show an indeterminate animation when `total` is absent. It SHALL use semantic tokens only and stay identifiable without color.

#### Scenario: Determinate
- **WHEN** a `ProgressBar` renders value 5 of 10 at width 40
- **THEN** the line shows half of the bar filled and `50%`, and is at most 40 characters

#### Scenario: Out of range
- **WHEN** value 12 of 10 is rendered
- **THEN** the bar is full and the percentage is `100%`

#### Scenario: Indeterminate
- **WHEN** no `total` is given
- **THEN** no percentage is shown and the animation advances while mounted

### Requirement: REQ-TUI-09 Task list
`TaskList` SHALL show items with a status among `pending`, `running`, `done`, `failed` and `skipped`, each with a distinct symbol and label, `running` animated like `Spinner`, and no line wider than the terminal.

#### Scenario: Statuses are distinguishable
- **WHEN** a `TaskList` with one item of each status renders with `NO_COLOR=1`
- **THEN** every status has a different symbol or label in the output

#### Scenario: Long item
- **WHEN** an item text exceeds the width
- **THEN** it is cut with an ellipsis and no line exceeds the width

### Requirement: REQ-TUI-10 Shared pure source
Components SHALL take tokens, symbols, layout and progress lines from the shared pure package (REQ-VIS-01). The package's public exports before this change SHALL keep working, and their rendered output SHALL NOT change.

#### Scenario: Existing exports
- **WHEN** an addon imports a previously exported token, layout or keymap function
- **THEN** it resolves and returns the same values as before
