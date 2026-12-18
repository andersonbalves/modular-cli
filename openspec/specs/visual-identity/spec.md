# visual-identity Specification

## Purpose

Guarantees that the TUI and the headless output of the Host share one visual language: the same tokens, symbols and layout rules come from a single pure source that does not load a UI framework.

## Requirements

### Requirement: REQ-VIS-01 One pure source
The tokens, palettes, status symbols and labels, text sanitization, spinner frames and the layout functions for tables, trees, viewports and progress lines SHALL come from one package that depends on no `@modular-cli` package, on no UI framework and on no Node.js module, and that performs no I/O.

#### Scenario: No framework or I/O dependency
- **WHEN** the package's manifest and sources are inspected by the checks
- **THEN** it declares no `react`, `ink` or `@modular-cli/*` dependency and imports no `node:` module

#### Scenario: Loading it loads no framework
- **WHEN** a headless command renders human output
- **THEN** no `react` or `ink` module has been loaded

### Requirement: REQ-VIS-02 Addons do not depend on it
Addons SHALL NOT declare the shared package as a dependency or peer. It SHALL reach them only through `tui-components` and the Host.

#### Scenario: Addon declares the package
- **WHEN** an example addon declares the shared package
- **THEN** the package boundary check fails naming the addon and the dependency

### Requirement: REQ-VIS-03 Same text in TUI and headless
For the same input, the plain text (ANSI removed) of a status, table, tree and progress line SHALL be equal between the TUI components and the Host renderer, at every tested width and theme.

#### Scenario: Table parity
- **WHEN** the same columns and rows render through `DataTable` and through a `table` block at width 60
- **THEN** the texts are equal

#### Scenario: Status parity
- **WHEN** a `status` block of each level and a `StatusAlert` of the same kind render
- **THEN** the texts are equal

#### Scenario: Progress parity
- **WHEN** a `ProgressBar` and a headless progress line render the same state and width (property test over values and widths)
- **THEN** the texts are equal

### Requirement: REQ-VIS-04 Semantic tokens only
Shared rendering code SHALL take colors only from semantic tokens resolved from the active palette, never from literal colors, and unknown theme names SHALL fall back to `dark` in both TUI and headless.

#### Scenario: Unknown theme in headless
- **WHEN** the theme setting is `solarized` and a `status` block renders
- **THEN** the colors resolve from `dark`

#### Scenario: Literal color rejected
- **WHEN** shared code contains a literal color value outside the palette definitions
- **THEN** the lint check fails
