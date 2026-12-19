# tui-components Specification

## Purpose

Provides the terminal design system shared by addons and modules (theming, keymap, components, error boundary and TUI mounting) so every interactive screen looks and behaves the same and shares one React/Ink instance.

## Requirements

### Requirement: REQ-TUI-01 Single React and Ink instance
`react` and `ink` SHALL be peer dependencies of the package, never bundled or declared as regular dependencies, so the host's single instance renders every addon view.

#### Scenario: Manifest declares peers
- **WHEN** the published package manifest is inspected
- **THEN** `react` and `ink` appear only in `peerDependencies`

### Requirement: REQ-TUI-02 Theme tokens
Components SHALL take colors only from semantic tokens (e.g. `text.primary`, `status.error`, `accent`) resolved from the active theme. The package SHALL ship `dark` and `light` palettes; an unknown theme name SHALL fall back to `dark`.

#### Scenario: Unknown theme
- **WHEN** the theme setting is `solarized` and no such palette exists
- **THEN** tokens resolve from `dark`

#### Scenario: Every token resolves
- **WHEN** any token is resolved in any built-in palette (property test)
- **THEN** it yields a color value

### Requirement: REQ-TUI-03 Monochrome output
When `NO_COLOR` is set or the terminal reports no color support, tokens SHALL resolve to no color, and status SHALL still be distinguishable by text or symbol.

#### Scenario: NO_COLOR
- **WHEN** a `StatusAlert` of kind error renders with `NO_COLOR=1`
- **THEN** the output contains no ANSI color codes and contains an error marker text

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

### Requirement: REQ-TUI-06 Addon error boundary
A render error in an addon view SHALL be caught by the addon error boundary, shown as a PT-BR error panel naming the addon, and reported to the host as `INTERNAL/UNEXPECTED_FAILURE`; the host process SHALL NOT crash.

#### Scenario: View throws while rendering
- **WHEN** an addon view throws during render
- **THEN** the boundary shows an error panel with the addon id and the host receives `INTERNAL/UNEXPECTED_FAILURE`

### Requirement: REQ-TUI-07 Mounting and static rendering
The package SHALL export `mountTui` (renders a view and resolves with its exit code when it calls `onExit`) and `renderToString` (renders once to text for headless output and tests).

#### Scenario: View exit
- **WHEN** a mounted view calls `onExit(0)`
- **THEN** `mountTui` resolves with exit code 0 and the terminal is restored

#### Scenario: Static render
- **WHEN** `renderToString` renders a `DataTable`
- **THEN** it returns the table text without leaving an Ink instance running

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

### Requirement: REQ-TUI-16 Screen information
The package SHALL export `useScreen()`, returning `fullScreen` (whether the view was mounted full screen), `rows` and `columns` of the body the view may use (the terminal size less the rows of the Host frame, REQ-TUI-19), updated when the terminal is resized. Outside a full-screen mount, `fullScreen` SHALL be `false`. `mountTui` SHALL accept `fullScreen` and, when it is true, render in the alternate screen buffer and restore the terminal in every way the view can end.

#### Scenario: Inside a full-screen mount
- **WHEN** a view mounted with `fullScreen: true` calls `useScreen()` in a 100 x 30 terminal
- **THEN** it gets `fullScreen: true`, `rows: 29` and `columns: 100`, the header taking one row

#### Scenario: Inline mount
- **WHEN** a view mounted without `fullScreen` calls `useScreen()`
- **THEN** it gets `fullScreen: false`

#### Scenario: Resize
- **WHEN** the terminal of a full-screen view shrinks to 20 rows
- **THEN** `useScreen()` returns `rows: 19` and the view redraws

### Requirement: REQ-TUI-17 Scroll area
The package SHALL export `ScrollView`, an area that fills the space its parent gives it, clips what does not fit and shows the end of its content. While active, `pgup` and `pgdown` SHALL move it by one page less one line, never past the top or the bottom. It SHALL contain no protocol or domain logic.

#### Scenario: Shows the end
- **WHEN** a `ScrollView` of 10 rows holds 30 lines
- **THEN** it shows lines 21 to 30

#### Scenario: Page up and back
- **WHEN** the user presses `pgup` and then `pgdown` in that `ScrollView`
- **THEN** it shows lines 12 to 21 and then lines 21 to 30 again

#### Scenario: Top limit
- **WHEN** the user presses `pgup` more times than there are pages
- **THEN** it shows lines 1 to 10

#### Scenario: Inactive
- **WHEN** the `ScrollView` is not active and the user presses `pgup`
- **THEN** it does not scroll

### Requirement: REQ-TUI-18 Scroll position is kept
While a `ScrollView` is scrolled up, content that grows or a change of the area's own height SHALL NOT move the visible lines, and a line SHALL say there is new content below, naming `pgdown`, until the reader reaches the bottom.

#### Scenario: Growth while scrolled up
- **WHEN** 5 lines are appended while the view is scrolled up
- **THEN** the visible lines do not change and a line naming `pgdown` says there is new content below

#### Scenario: Area shrinks while scrolled up
- **WHEN** the area of a `ScrollView` scrolled up loses 2 rows
- **THEN** its first visible line stays the same

### Requirement: REQ-TUI-19 Host frame header
`mountTui` SHALL draw a one-row header above every view it mounts, showing the addon id and, when the command is not the addon's root command, ` › ` and the rest of the command path, in the secondary tone, cut to the terminal width. Inline, the header SHALL stay in the scrollback with the view; full screen, it SHALL hold the first row. The view SHALL NOT draw into the header.

#### Scenario: Header of a root command
- **WHEN** the view of `devin`, the root command of addon `devin`, is mounted
- **THEN** the first row reads `devin` and the view starts on the second row

#### Scenario: Header of a subcommand
- **WHEN** the view of `config set` of module `config` is mounted
- **THEN** the header reads `config › set`

#### Scenario: Narrow terminal
- **WHEN** the header text is longer than the terminal width
- **THEN** it is cut to one row

### Requirement: REQ-TUI-20 Reserved Host footer
`mountTui` SHALL reserve a footer below every view for Host content. It SHALL take no row while the Host has nothing to show, and the view SHALL NOT draw into it. Its rows, when drawn, SHALL be subtracted from the body `useScreen()` reports.

#### Scenario: Empty footer takes no space
- **WHEN** a full-screen view is mounted in a 100 x 30 terminal and the Host has no footer content
- **THEN** the view's last row is the terminal's last row
