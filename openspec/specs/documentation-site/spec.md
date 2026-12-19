# documentation-site Specification

## Purpose

Help users, Addon authors and contributors learn and verify CLI behavior on a static website.

## Requirements

### Requirement: REQ-DOC-01 Static documentation experience
The site SHALL serve a PT-BR landing page, current documentation and changelog with local search, Catppuccin light and dark themes and no runtime service dependency.

#### Scenario: Static hosting under a prefix
- **WHEN** a reader opens a deep link on a static host under a configured base path with external requests blocked
- **THEN** navigation, theme switching, assets and search work locally
- **AND** the landing page offers Documentação, Desenvolvimento de Addons, Referência and Arquitetura with independent navigation

### Requirement: REQ-DOC-02 Guided learning
The site SHALL provide runnable guides for users and Addon authors and explain the architecture to contributors.

#### Scenario: Follow the guides
- **WHEN** readers follow the installation and Hello tutorials with the stated registry prerequisites
- **THEN** they can run a command, configure the CLI, manage Addons and permissions, automate JSON output and create, test, package and publish an Addon to a test registry
- **AND** contributors can find the Host lifecycle, FCIS flows, testing workflow and architectural decisions

### Requirement: REQ-DOC-03 Generated reference
The site SHALL derive command paths, arguments and flags from current public command metadata and SDK reference from public exports.

#### Scenario: Changed source
- **WHEN** a public flag or SDK signature changes and documentation is built
- **THEN** the reference reflects the change without editing a second declaration

#### Scenario: Missing source
- **WHEN** required metadata is missing or malformed
- **THEN** the build fails naming the source and produces no successful release

### Requirement: REQ-DOC-04 Interactive diagrams
Readers SHALL be able to explore fenced Mermaid diagrams and selected repository flow diagrams as scalable graphics.

#### Scenario: Navigate a large flow
- **WHEN** a reader zooms, drags, pinches, fits, resets, enters or leaves fullscreen
- **THEN** the diagram stays navigable with pointer and keyboard alternatives and normal page scrolling remains available
- **AND** source copy and SVG and PNG downloads work in both themes

#### Scenario: Broken diagram
- **WHEN** a diagram cannot render
- **THEN** source text remains available with a visible diagnostic and the rest of the page works

### Requirement: REQ-DOC-05 Real terminal examples
The site SHALL present actual CLI output with terminal styling, selectable headless text and locally replayable Ink sessions.

#### Scenario: Headless greeting
- **WHEN** a reader opens the example for `modular-cli hello say Ana`
- **THEN** its command can be copied separately from the captured greeting and line breaks and ANSI styles are preserved

#### Scenario: Ink greeting
- **WHEN** a reader plays the recording of `modular-cli hello ask`
- **THEN** the real prompt, typing, confirmation and greeting appear in order with the captured dimensions and cursor updates
- **AND** the reader can pause and restart playback without running commands in the browser
