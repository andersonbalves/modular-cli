# documentation-experience Specification

## Purpose

Help readers run the modular CLI, develop Addons and consult public contracts within one accessible static documentation site.

## Requirements

### Requirement: REQ-DX-01 Visual language

The site SHALL use shared typography, semantic colors, surfaces and curved shapes across light and dark themes. A visual intersection MUST identify a verified shared contract in text.

#### Scenario: Mobile reading order

- **WHEN** reading on a narrow screen or zooming
- **THEN** At 390 px and 200% browser zoom on desktop, headings, actions and labels remain legible without page-wide horizontal scrolling. Graphics never cover text or intercept focus. Module names remain visible without color.

### Requirement: REQ-DX-02 Home and learning paths

The PT-BR home SHALL pair a copyable install command and prerequisites with a real terminal preview in an asymmetric composition. It SHALL expose separate use and authoring paths and a navigable ecosystem overview.

#### Scenario: First visit

- **WHEN** choosing a learning path
- **THEN** “Usar a CLI” and “Criar um Addon” lead to distinct guides. Both paths reach the same installation and configuration URLs. On narrow screens the preview follows the actions. Copying excludes prompts and output.

### Requirement: REQ-DX-03 Module pages

Core, Skills and Devin SHALL share navigation and the order of overview, installation, example, configuration and reference where applicable, with individual accent colors and opening compositions.

#### Scenario: Switching modules

- **WHEN** moving from Core to an Addon
- **THEN** Each page identifies the module by name, offers its own verified setup and example, and links to the relevant commands or contracts. Shared prerequisites resolve to canonical guides.

### Requirement: REQ-DX-04 Editorial components and copy safety

Guides SHALL show ordered procedures, project trees and typed options with suitable native components. Each copy action MUST contain only the commands needed for one stated goal.

#### Scenario: Maintenance guide

- **WHEN** copying a maintenance example
- **THEN** Updating, changing channels, pinning versions, rolling back and uninstalling have independent examples. Warnings precede destructive actions. The first Addon guide connects its file tree to a runnable example and expected output.

### Requirement: REQ-DX-05 Command discovery

The reference SHALL group generated commands by family and support local lookup by path and flag. Detail pages SHALL show syntax, arguments, options, available examples, documented output and errors with relevant links.

#### Scenario: Finding a command

- **WHEN** looking up an option
- **THEN** A search for a known flag reaches its command. Each generated path appears once in the grouped index. Missing metadata never produces invented examples or defaults.

### Requirement: REQ-DX-06 Public API reference

Every public export of SDK, SDK testing and TUI Components SHALL have a stable, searchable Fumadocs destination. Pages MUST preserve signatures, overloads, type parameters, properties, optionality, documented defaults, returns, errors, examples and cross-references where supplied.

#### Scenario: Following a type

- **WHEN** browsing the TUI package
- **THEN** DataTable links to DataTableProps within the same navigation and theme. A symbol without prose retains its signature. Identical names in different entry points resolve independently.

#### Scenario: Invalid input

- **WHEN** validating the generated reference
- **THEN** Missing, empty, malformed or incompatible reflection data, conflicting routes and broken internal symbol links stop publication with a source diagnostic. The previous export remains available.

### Requirement: REQ-DX-07 TUI gallery
Public visual components SHALL pair a real Ink capture with its matching source, props and related types. A component's reference page SHALL show its props table, resolved from the type of its props parameter, next to its signature. Interactive examples MUST include keyboard guidance, local replay controls and a text alternative.

#### Scenario: Inspecting a component
- **WHEN** comparing preview states
- **THEN** DataTable exposes populated and empty examples with corresponding code. A keyboard-driven selection example can be played and paused without autoplay. Missing or unsafe required captures fail the build.

#### Scenario: Props on the component page
- **WHEN** a reader opens the reference page of `SelectList`
- **THEN** the page shows the props of `SelectListProps` as a table without opening another page

### Requirement: REQ-DX-08 Diagram consistency

Fenced Mermaid and imported flow diagrams SHALL share theme-aware typography, borders, fills and connectors. Meaning MUST remain available without color.

#### Scenario: Theme switch

- **WHEN** switching between light and dark
- **THEN** Both diagram sources update on theme change. Zoom, pan, fit, reset, fullscreen, keyboard controls, source copy and SVG/PNG export remain usable. Invalid diagrams retain readable source and a diagnostic.

### Requirement: REQ-DX-09 Static delivery

All routes, previews, local search, fonts and navigation SHALL work under a configured prefix without external requests. The site MUST support keyboard navigation, visible focus and reduced motion.

#### Scenario: Published links

- **WHEN** testing a prefixed export
- **THEN** Opening a previous package index under the prefix reaches the native index. Search opens and closes with focus restored. Direct symbol links work on reload with external requests blocked.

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
