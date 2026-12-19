# showcase-addon Specification

## Purpose

Provides a reference Addon that shows every public TUI component, presentation block and `ui` behavior as the Host renders them, so authors and maintainers can see the visual identity without writing code, and so the catalog cannot silently fall behind the public contracts.

## Requirements

### Requirement: REQ-SHOW-01 Public contract only
The showcase SHALL be an Addon with id and command prefix `showcase` that depends only on `@modular-cli/sdk`, `@modular-cli/tui-components` and their peers, declares no permissions, and passes `verifyAddon`.

#### Scenario: Conformance
- **WHEN** `verifyAddon` runs on the showcase manifest with its fixtures
- **THEN** every check passes

#### Scenario: No permissions
- **WHEN** the manifest is inspected
- **THEN** it declares no `permissions`

### Requirement: REQ-SHOW-02 Commands
The showcase SHALL provide `showcase gallery` (view-only), `showcase demo <Component>`, `showcase catalog`, `showcase blocks`, `showcase progress`, `showcase spinner` and `showcase errors`. Each headless command SHALL also support `--json`.

#### Scenario: Gallery outside a terminal
- **WHEN** `showcase gallery` runs with `CI=true`
- **THEN** it fails with `VALIDATION/TUI_REQUIRED` and exit code 2

#### Scenario: Catalog in JSON
- **WHEN** `showcase catalog --json` runs
- **THEN** stdout is one envelope whose `data` lists every catalog entry with its kind and where to see it

### Requirement: REQ-SHOW-03 Catalog completeness
Every component exported by `@modular-cli/tui-components`, every kind in the block vocabulary and every method of the `ui` port SHALL appear in the catalog, or in an explicit exclusion list with a stated reason. A public export that is in neither SHALL fail the test suite.

#### Scenario: New component without example
- **WHEN** `tui-components` exports a component that the catalog does not list and the exclusion list does not mention
- **THEN** the completeness test fails naming the export

#### Scenario: Stale exclusion
- **WHEN** the exclusion list names something that is no longer exported
- **THEN** the completeness test fails naming the entry

#### Scenario: New block kind
- **WHEN** the SDK adds a block kind that `showcase blocks` does not demonstrate
- **THEN** the completeness test fails naming the kind

### Requirement: REQ-SHOW-04 Gallery navigation
The gallery SHALL list every catalog component on the left and show the selected component's live preview, summary and the props it accepts on the right. Arrow keys or `j`/`k` SHALL move the selection, `enter` SHALL move focus into the preview and `esc` SHALL return focus to the list or, from the list, exit with code 0. `ctrl+c` SHALL cancel as for any view.

#### Scenario: Select a component
- **WHEN** the user moves the selection to `DataTable`
- **THEN** the preview shows a `DataTable` with sample rows and the props are listed

#### Scenario: Exit
- **WHEN** the user presses `esc` while the list is focused
- **THEN** the view exits with code 0 and the terminal is restored

### Requirement: REQ-SHOW-05 Preview controls
The gallery SHALL let the user switch the preview theme between `dark` and `light`, turn color on or off, and choose the preview width among 40, 60, 80, 120 columns and the terminal width. The controls SHALL change only the preview, and the active values SHALL be visible in the key hint bar.

#### Scenario: Color off
- **WHEN** the user turns color off
- **THEN** the preview renders without color and status components keep their symbol and label

#### Scenario: Width
- **WHEN** the user selects width 40 with a `DataTable` previewed
- **THEN** no preview line is wider than 40 columns

#### Scenario: Controls do not leak
- **WHEN** the user switches the theme to `light`
- **THEN** the list, the key hint bar and the frame keep the theme the view started with

### Requirement: REQ-SHOW-06 Interactive previews
For input components (`SelectList`, `MultiSelectList`, `TextInput`) and for animated ones (`Spinner`, `ProgressBar`, `TaskList`), focusing the preview SHALL let the user operate the component with its own keys and see it animate, using fixed sample data and no side effects. Reserved keys SHALL keep their meaning.

#### Scenario: Operate a list
- **WHEN** the preview of `SelectList` is focused and the user presses the down arrow
- **THEN** the sample selection moves

#### Scenario: Reserved key
- **WHEN** a preview is focused and the user presses `esc`
- **THEN** focus returns to the list

### Requirement: REQ-SHOW-07 Headless demonstrations
`showcase blocks` SHALL render one sample of each block kind, and `--kind <name>` SHALL render only that kind. `showcase progress` SHALL drive a progress bar through the `ui` port over `--steps` steps with `--delay` milliseconds between them. `showcase spinner` SHALL show a spinner that ends in success, or in failure with `--fail`. `showcase errors` SHALL fail with the category named by `--category`, with its message and hint.

#### Scenario: One kind
- **WHEN** `showcase blocks --kind table` runs
- **THEN** stdout contains a table sample and no other block kind

#### Scenario: Unknown kind
- **WHEN** `showcase blocks --kind nope` runs
- **THEN** it fails with `VALIDATION/INVALID_BLOCK_KIND` listing the valid kinds and exit code 2

#### Scenario: Progress without delay
- **WHEN** `showcase progress --steps 5 --delay 0` runs with stderr redirected
- **THEN** it completes, stdout holds the result and stderr is empty

#### Scenario: Failure demonstration
- **WHEN** `showcase errors --category not-found` runs
- **THEN** stderr shows a `NOT_FOUND` failure with a hint and the exit code is 4

### Requirement: REQ-SHOW-08 Deterministic and effect free
Every sample SHALL come from fixed data in the Addon. The showcase SHALL NOT read files, the environment or the network, SHALL NOT call `auth`, and with `--delay 0` SHALL produce the same output on every run.

#### Scenario: Same output twice
- **WHEN** `showcase blocks` runs twice without color and with the same width
- **THEN** both outputs are equal

### Requirement: REQ-SHOW-09 Development availability
The showcase SHALL be loadable with `MODULAR_CLI_DEV_ADDONS` and from the repository task that runs the CLI, and SHALL be part of the example Addons that the development publishing flow publishes.

#### Scenario: Run from the repository
- **WHEN** the CLI runs through the repository task with the showcase directory in `MODULAR_CLI_DEV_ADDONS`
- **THEN** `showcase catalog` lists its entries and exits 0

#### Scenario: Published with the examples
- **WHEN** the examples are published for development
- **THEN** `@modular-cli/addon-showcase` is among the published packages

### Requirement: REQ-SHOW-10 Single component demo
`showcase demo <Component>` SHALL render only the named catalog component's gallery demo, with keyboard focus and the full terminal width, and a key hint for leaving. `esc` or `q` SHALL exit with code 0, unless the focused demo is a text input, where only `esc` exits. The catalog SHALL show `showcase demo <Component>` as where to see each component.

#### Scenario: Known component
- **WHEN** `showcase demo SelectList` runs in a terminal
- **THEN** only the `SelectList` demo is shown, it reacts to `↓` and `Enter`, and `esc` exits with code 0

#### Scenario: Text input keeps `q`
- **WHEN** `showcase demo TextInput` runs and the user types `q`
- **THEN** `q` is typed into the field and the command keeps running

#### Scenario: Unknown component
- **WHEN** `showcase demo Nope` runs
- **THEN** it fails with category `VALIDATION`, exit code 2, and a message that lists the valid component names

#### Scenario: Outside a terminal
- **WHEN** `showcase demo SelectList` runs with `CI=true`
- **THEN** it fails with `VALIDATION/TUI_REQUIRED` and exit code 2
