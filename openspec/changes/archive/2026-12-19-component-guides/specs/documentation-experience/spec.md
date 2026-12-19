## MODIFIED Requirements

### Requirement: REQ-DX-07 TUI gallery
Public visual components SHALL pair a real Ink capture with its matching source, props and related types. A component's reference page SHALL show its props table, resolved from the type of its props parameter, next to its signature. Interactive examples MUST include keyboard guidance, local replay controls and a text alternative.

#### Scenario: Inspecting a component
- **WHEN** comparing preview states
- **THEN** DataTable exposes populated and empty examples with corresponding code. A keyboard-driven selection example can be played and paused without autoplay. Missing or unsafe required captures fail the build.

#### Scenario: Props on the component page
- **WHEN** a reader opens the reference page of `SelectList`
- **THEN** the page shows the props of `SelectListProps` as a table without opening another page
