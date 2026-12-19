# Spec Delta

## MODIFIED Requirements

### Requirement: REQ-TUI-04 Reserved global shortcuts
The keymap SHALL reserve `ctrl+c` (cancel and exit with `CANCELLED`), `esc` (back) and `?` (help). An addon registering a reserved key SHALL have that registration ignored and reported as a conflict in development. A view MAY handle the back action through a back handler; the most recently mounted active handler SHALL receive `esc`, and without one `esc` SHALL do nothing inside an addon view.

#### Scenario: Addon tries to override ctrl+c
- **WHEN** an addon view registers a handler for `ctrl+c`
- **THEN** pressing `ctrl+c` still cancels, and the conflict is reported naming the addon and the key

#### Scenario: Cancel action
- **WHEN** a long action is running and the user presses `ctrl+c`
- **THEN** the action's abort signal is triggered and the view exits with `CANCELLED/OPERATION_CANCELLED`

#### Scenario: View handles back
- **WHEN** a view has an active back handler and the user presses `esc`
- **THEN** that handler runs once and the view does not exit

#### Scenario: Nested back handlers
- **WHEN** a view with a back handler opens an overlay with its own back handler and the user presses `esc`
- **THEN** only the overlay's handler runs; after the overlay unmounts, `esc` reaches the view's handler again

### Requirement: REQ-TUI-05 Components
The package SHALL export layout (`Stack`, `Row`, `Panel`, `Divider`, `KeyHintBar`, `Collapsible`), data display (`Text`, `Badge`, `StatusAlert`, `Spinner`, `ProgressBar`, `TaskList`, `DataTable`, `TreeView`, `Markdown`, `DiffView`) and input (`SelectList`, `MultiSelectList`, `TextInput`, `PromptInput`) components.

#### Scenario: Table fits the terminal
- **WHEN** a `DataTable` renders in a terminal of width W (property test over widths and rows)
- **THEN** no rendered line exceeds W characters

#### Scenario: Long list scrolls
- **WHEN** a `SelectList` has more items than visible rows and the cursor moves past the last visible item
- **THEN** the window scrolls so the selected item is always visible

## ADDED Requirements

### Requirement: REQ-TUI-11 Prompt input
`PromptInput` SHALL edit multi-line text: `enter` submits non-blank text, `alt+enter`, `ctrl+j` and `shift+enter` (where the terminal reports it) insert a line break, arrows move within and across lines, `up` on the first line and `down` on the last line browse the submitted history, and pasted text keeps its line breaks. While focused it SHALL capture text so `?` is typed (REQ-TUI-04). It SHALL never draw a line wider than the terminal.

#### Scenario: Multi-line submit
- **WHEN** the user types `a`, presses `ctrl+j`, types `b` and presses `enter`
- **THEN** `onSubmit` receives `"a\nb"` and the field is cleared

#### Scenario: Blank text is not submitted
- **WHEN** the field contains only spaces and line breaks and the user presses `enter`
- **THEN** `onSubmit` is not called

#### Scenario: History
- **WHEN** `"one"` and `"two"` were submitted and the user presses `up` twice in an empty field
- **THEN** the field shows `"one"`, and `down` twice returns to the empty draft

#### Scenario: Editing invariant (property)
- **WHEN** any sequence of insertions, deletions and cursor moves is applied
- **THEN** the cursor stays within the text and the text equals the inserted characters minus the deleted ones

### Requirement: REQ-TUI-12 Prompt completion
`PromptInput` SHALL accept completion triggers (a character such as `/` or `@` and a provider returning items for the query typed after it). While a trigger is active it SHALL show the items in a list above the field; `up`/`down` move the selection, `tab` or `enter` replace the trigger and query with the item's insert text, and `esc` closes the list through the back handler without clearing the field.

#### Scenario: Mention completion
- **WHEN** the user types `@src/ma` and the provider returns `src/main.ts`
- **THEN** the list shows `src/main.ts`, and `tab` turns the text into `@src/main.ts `

#### Scenario: Esc closes the list only
- **WHEN** the completion list is open and the user presses `esc`
- **THEN** the list closes, the typed text stays, and the view's own back handler does not run

#### Scenario: Slow provider
- **WHEN** the provider has not answered yet
- **THEN** the list shows a loading line, and an answer for an outdated query is discarded

### Requirement: REQ-TUI-13 Markdown
`Markdown` SHALL render CommonMark headings, paragraphs, emphasis, inline code, links (text plus URL), ordered and unordered lists, block quotes, fenced code blocks, tables and thematic breaks with semantic tokens, wrapping text to the terminal width. Incomplete markdown (an unclosed fence or emphasis while streaming) SHALL render without throwing. Terminal control sequences in the source SHALL be sanitized.

#### Scenario: Streaming fence
- **WHEN** `Markdown` renders text ending inside an unclosed fenced code block
- **THEN** the open block renders as code and no error is raised

#### Scenario: Width (property)
- **WHEN** any markdown renders at width W
- **THEN** no line exceeds W characters, except code lines, which are cut with an ellipsis

#### Scenario: Without color
- **WHEN** a heading, a code block and a quote render with `NO_COLOR=1`
- **THEN** each is still distinguishable by symbols or indentation

### Requirement: REQ-TUI-14 Diff view
`DiffView` SHALL show the change from an old to a new text for a file path as unified hunks with line numbers, added and removed lines marked by `+` and `-` as well as color, a configurable number of context lines, and a new file when the old text is absent. A diff longer than its height limit SHALL be cut with a line stating how many lines were hidden.

#### Scenario: Edited file
- **WHEN** a `DiffView` renders a change of one line in a 100-line file with 3 context lines
- **THEN** it shows one hunk with 3 lines before, the `-` and `+` lines and 3 lines after, with line numbers

#### Scenario: New file
- **WHEN** the old text is absent
- **THEN** every line is shown as added and the header marks the file as new

#### Scenario: Round trip (property)
- **WHEN** a diff is computed for any old and new text
- **THEN** applying its hunks to the old text yields the new text

### Requirement: REQ-TUI-15 Collapsible
`Collapsible` SHALL show a one-line summary with an expand marker and, when expanded, its children. It SHALL be toggled by a key the view chooses, and SHALL show the number of hidden lines when collapsed if the caller gives it.

#### Scenario: Toggle
- **WHEN** a collapsed `Collapsible` with summary `Pensando` is toggled
- **THEN** its children render below the summary and the marker changes
