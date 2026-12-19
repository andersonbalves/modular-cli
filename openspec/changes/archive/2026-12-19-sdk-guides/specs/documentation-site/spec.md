## MODIFIED Requirements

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
