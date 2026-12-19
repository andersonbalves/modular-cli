# Spec Delta

## ADDED Requirements

### Requirement: REQ-DX-10 Addon track navigation
The Addon section SHALL present its guides as an ordered path with previous and next links, and the section index SHALL state who each guide is for and what the reader will have at its end.

#### Scenario: Moving along the path
- **WHEN** a reader finishes a guide
- **THEN** the next guide in the path is one action away and the current step is visible in the navigation
- **AND** each guide can still be opened directly from search

### Requirement: REQ-DX-11 Demo placement and motion
A component demo GIF SHALL appear after the page title and before the static previews, keep its aspect ratio at every width without horizontal scrolling and never move text while loading.

#### Scenario: Narrow screen
- **WHEN** reading a component page at 390 px
- **THEN** the GIF scales to the content width with its height reserved before it loads
- **AND** keyboard focus and reading order are unchanged

### Requirement: REQ-DX-12 Learning prose over reference dumps
Guides rewritten from repository documents SHALL be organized by reader goal, show each procedure as ordered steps with expected output, and put background in a short lead rather than before the first action.

#### Scenario: Installing an Addon
- **WHEN** a reader opens the install and distribute guide
- **THEN** the first command appears before any explanation longer than three sentences
- **AND** destructive actions are preceded by a warning
