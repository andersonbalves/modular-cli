# Spec Delta

## ADDED Requirements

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
The Addon section SHALL offer an ordered path from the first Addon through headless blocks, TUI, permissions, testing, installation and distribution, and a page for the watch mode. Each procedure MUST give copyable commands for one goal and the expected output.

#### Scenario: Follow the path
- **WHEN** an author follows the track with the stated registry prerequisites
- **THEN** they install an Addon from a test registry, see the policy and permissions decision, and reinstall after a change
- **AND** the guide covers uninstalling and rolling back

#### Scenario: Watch page
- **WHEN** an author opens the watch page
- **THEN** it states the leading-flag rule, the CI refusal, the development Addon variable and the polling interval variable
- **AND** it explains the development link rules, including that a link is never committed

### Requirement: REQ-DOC-09 Host and operations explained
The Architecture section SHALL explain the Host boot and command lifecycle, two-stage loading, trust and policy, telemetry and its audit exception, and read-only diagnostics, consistently with the accepted ADRs and without duplicating their text.

#### Scenario: Reader needs the rationale
- **WHEN** a page states a rule that an ADR decided
- **THEN** it links to that ADR page instead of restating its rationale

### Requirement: REQ-DOC-10 Examples of real output
The site SHALL show captured output for the Showcase catalog, the same command with `--json`, an error and a CLI with no installed Addon, each validated by the capture rules.

#### Scenario: Error example
- **WHEN** the error scenario runs
- **THEN** the page shows the real message and exit code and the example links to the error reference

#### Scenario: Output changes
- **WHEN** a Host or Showcase change alters one of these outputs
- **THEN** the capture fails naming the scenario and its reproduction command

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
