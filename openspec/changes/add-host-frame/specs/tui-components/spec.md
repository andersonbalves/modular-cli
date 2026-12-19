## ADDED Requirements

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

## MODIFIED Requirements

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
