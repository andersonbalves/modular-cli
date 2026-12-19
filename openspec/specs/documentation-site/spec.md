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

### Requirement: REQ-DOC-06 Accepted decisions by scan
The site SHALL publish every ADR in `docs/adr/` whose status is accepted, discovered by scanning the directory, and no other. Published routes of already published decisions MUST NOT change.

#### Scenario: New accepted ADR
- **WHEN** an ADR with status accepted is added and the site is built
- **THEN** it appears in the decisions index and on its own page with no list edited by hand

#### Scenario: Proposed or superseded ADR
- **WHEN** an ADR is proposed, or superseded and without an accepted successor
- **THEN** it is not published and the build does not fail

#### Scenario: Malformed ADR
- **WHEN** an accepted ADR has no title or an unreadable status
- **THEN** the build fails naming the file and publishes nothing

### Requirement: REQ-DOC-07 Repository diagrams
The site SHALL import the package graph and each flow diagram the documentation names from the repository as interactive diagrams, failing the build when a named source is missing.

#### Scenario: Named flow
- **WHEN** the Architecture section references the command execution, watch or self-update flow
- **THEN** the page shows the repository diagram with the standard diagram controls

#### Scenario: Missing source
- **WHEN** a named diagram file is absent
- **THEN** the build fails naming the path

### Requirement: REQ-DOC-08 Addon authoring track
The Addon section SHALL offer an ordered path from the first Addon through headless blocks, TUI, permissions, testing, installation and distribution, and a page for the watch mode, followed by reference-style groups for TUI components, the SDK, responses and functional programming. Each procedure MUST give copyable commands for one goal and the expected output.

#### Scenario: Follow the path
- **WHEN** an author follows the track with the stated registry prerequisites
- **THEN** they install an Addon from a test registry, see the policy and permissions decision, and reinstall after a change
- **AND** the guide covers uninstalling and rolling back

#### Scenario: Watch page
- **WHEN** an author opens the watch page
- **THEN** it states the leading-flag rule, the CI refusal, the development Addon variable and the polling interval variable
- **AND** it explains the development link rules, including that a link is never committed

#### Scenario: Reference groups
- **WHEN** an author opens the Addon section
- **THEN** the navigation shows the ordered path first and then the Componentes TUI, SDK, Respostas and Programação funcional groups

### Requirement: REQ-DOC-09 Host and operations explained
The Architecture section SHALL explain the Host boot and command lifecycle, two-stage loading, trust and policy, telemetry and its audit exception, and read-only diagnostics, consistently with the accepted ADRs and without duplicating their text.

#### Scenario: Reader needs the rationale
- **WHEN** a page states a rule that an ADR decided
- **THEN** it links to that ADR page instead of restating its rationale

### Requirement: REQ-DOC-10 Examples of real output
The site SHALL show captured output for the Showcase catalog, the same command with `--json`, an error, a CLI with no installed Addon, each block kind of `showcase blocks --kind <kind>` and each error category of `showcase errors --category <category>`, each validated by the capture rules.

#### Scenario: Error example
- **WHEN** the error scenario runs
- **THEN** the page shows the real message and exit code and the example links to the error reference

#### Scenario: Output changes
- **WHEN** a Host or Showcase change alters one of these outputs
- **THEN** the capture fails naming the scenario and its reproduction command

#### Scenario: Block and category coverage
- **WHEN** the SDK vocabulary and the Showcase cover a block kind or an error category
- **THEN** a validated capture exists for it and its Respostas page shows it

### Requirement: REQ-DOC-11 Contributor entry point
The repository SHALL hold a `CONTRIBUTING.md` at its root and the site's contribution page SHALL summarize it with a link instead of repeating it.

#### Scenario: Contribution page
- **WHEN** a reader opens the contribution page
- **THEN** it summarizes the process in a few lines and links to `CONTRIBUTING.md`

### Requirement: REQ-DOC-12 No duplicate sources
Documentation content that the site rewrites SHALL live in one place. A repository document whose content the site or `CONTRIBUTING.md` absorbed MUST be deleted, and no link in the repository may point to a deleted document.

#### Scenario: Link check
- **WHEN** the documentation checks run after the migration
- **THEN** no Markdown or MDX link targets a removed file
