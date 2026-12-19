## MODIFIED Requirements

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
