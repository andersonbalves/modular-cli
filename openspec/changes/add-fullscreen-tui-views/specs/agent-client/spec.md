## ADDED Requirements

### Requirement: REQ-AGENT-14 Full-screen chat layout
When the view is mounted full screen, the prompt (or what replaces it), the status bar and the key hints SHALL stay at the bottom, and the transcript SHALL fill the rest, showing its latest lines. `pgup` and `pgdown` SHALL scroll the transcript by one page, and new output SHALL NOT move a transcript the reader scrolled up. Mounted inline, the view SHALL keep today's rendering.

#### Scenario: Fixed prompt
- **WHEN** a full-screen chat of 30 rows has a transcript longer than the screen
- **THEN** the prompt, status bar and key hints occupy the last rows, and the rows above show the end of the transcript

#### Scenario: Scroll back
- **WHEN** the user presses `pgup` in that chat
- **THEN** the transcript shows the page above, and the key hints include `pgup`/`pgdown`

#### Scenario: Output while scrolled up
- **WHEN** the agent streams a message while the user is scrolled up
- **THEN** the visible lines stay the same and a line says there are new messages, until `pgdown` reaches the bottom
