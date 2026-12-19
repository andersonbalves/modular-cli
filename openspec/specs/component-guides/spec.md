# component-guides Specification

## Purpose
TBD - created by archiving change component-guides. Update Purpose after archive.

## Requirements

### Requirement: REQ-GUIDE-01 One guide per public component
The Addon section SHALL contain a Componentes TUI group with one guide page for every public visual component that the Showcase catalog lists, and an index page. The set of guide pages MUST match the catalog: the build SHALL fail naming each catalog component without a guide and each guide without a catalog component.

#### Scenario: Every component has a guide
- **WHEN** the site is built
- **THEN** each catalog component (for example `SelectList`) has a guide page under the Componentes TUI group of the Addon section
- **AND** the Componentes TUI index lists every guide with a one-line summary and shows the gallery overview

#### Scenario: New component without a guide
- **WHEN** a component is added to the Showcase catalog and no guide page exists for it
- **THEN** the build fails naming the component

#### Scenario: Guide for a removed component
- **WHEN** a guide page exists for a name the catalog no longer lists
- **THEN** the build fails naming the page

### Requirement: REQ-GUIDE-02 Guide content
Each component guide SHALL state what the component is for, when to use it and when to prefer another component, a minimal copyable example that imports only from `@modular-cli/tui-components` and `@modular-cli/sdk`, the keys it handles (or that it handles none), its demo GIF and its props table. The guide text SHALL be PT-BR; prop descriptions come from the code.

#### Scenario: Interactive component
- **WHEN** a reader opens the `SelectList` guide
- **THEN** the page shows the keys `↑`/`↓` (or `j`/`k`), `Enter` and the paging keys it handles, the GIF of `SelectList` in use and a table with `items`, `onSelect`, `visibleCount` and `isFocused`, each with type, optionality, default where documented and description

#### Scenario: Example compiles
- **WHEN** the documentation checks run
- **THEN** every guide example type-checks against the current public packages, and an example that does not fails the check naming the guide

### Requirement: REQ-GUIDE-03 Generated type tables
Any documentation page SHALL be able to show the fields of a public type of `sdk`, `sdk-testing` or `tui-components` as a table generated from the same public reference the site already derives from the code, by package and export name. A table SHALL list every documented property with its name, type, optionality, documented default and description. The build SHALL fail when a table names an export that does not exist or has no properties.

#### Scenario: Table in a guide
- **WHEN** a guide asks for the table of `SelectListProps` from `tui-components`
- **THEN** the page shows the same properties, types and optionality as the reference page of `SelectListProps`

#### Scenario: Unknown export
- **WHEN** a page asks for a table of an export that the package does not have
- **THEN** the build fails naming the page and the export

#### Scenario: Type changes in code
- **WHEN** a public type gains a property and the site is rebuilt
- **THEN** every table of that type shows the new property without editing a page

### Requirement: REQ-GUIDE-04 Required descriptions
Every property shown in a generated table SHALL have a description taken from the code's documentation comment, written in English. The build SHALL fail naming each package, type and property shown without a description. Properties of types no table shows are not checked.

#### Scenario: Missing description
- **WHEN** a table shows a property whose documentation comment is empty
- **THEN** the build fails naming the package, the type and the property

#### Scenario: Description source
- **WHEN** a property's documentation comment changes in the code
- **THEN** the next build shows the new text in every table of that type
