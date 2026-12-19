## ADDED Requirements

### Requirement: REQ-TUI-16 Screen information
The package SHALL export `useScreen()`, returning `fullScreen` (whether the view was mounted full screen), `rows` and `columns`, updated when the terminal is resized. Outside a full-screen mount, `fullScreen` SHALL be `false`. `mountTui` SHALL accept `fullScreen` and, when it is true, render in the alternate screen buffer and restore the terminal in every way the view can end.

#### Scenario: Inside a full-screen mount
- **WHEN** a view mounted with `fullScreen: true` calls `useScreen()` in a 100 x 30 terminal
- **THEN** it gets `fullScreen: true`, `rows: 30` and `columns: 100`

#### Scenario: Inline mount
- **WHEN** a view mounted without `fullScreen` calls `useScreen()`
- **THEN** it gets `fullScreen: false`

#### Scenario: Resize
- **WHEN** the terminal of a full-screen view shrinks to 20 rows
- **THEN** `useScreen()` returns `rows: 20` and the view redraws
